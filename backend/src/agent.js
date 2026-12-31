import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import {
  Client,
  StreamableHTTPClientTransport
} from "@modelcontextprotocol/client";
import dotenv from "dotenv";
import { randomUUID } from "node:crypto";

dotenv.config();

const bedrock = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || "ap-south-1",
});

const mcpClient = new Client({
  name: "voxara-agent",
  version: "1.0.0"
});

let mcpConnected = false;
let tools = [];


async function connectMCP() {
  if (mcpConnected) return;

  const mcpUrl = process.env.MCP_URL || "http://localhost:4000/mcp";
  const transport = new StreamableHTTPClientTransport(
    new URL(mcpUrl),
    {
      requestInit: {
        headers: {
          "x-mcp-secret": process.env.MCP_SECRET
        }
      }
    }
  );

  console.log("Step 1: Connecting to MCP...");
  await mcpClient.connect(transport);

  console.log("Step 2: MCP connected. Listing tools...");
  const toolsResult = await mcpClient.listTools();

  console.log("Step 3: Tools received:", toolsResult.tools.map(t => t.name));

  tools = toolsResult.tools.map((tool) => ({
    toolSpec: {
      name: tool.name,
      description: tool.description,
      inputSchema: {
        json: tool.inputSchema,
      },
    },
  }));

  mcpConnected = true;
}


export async function processMessage(
  userMessage,
  userId,
  conversationHistory = [],
  requestId = randomUUID()
) {

  await connectMCP();

  let taskData = null;
  let notificationData = null;
  let assistantMessage = null;

  const currentDateTime = new Date().toISOString();
  const systemPrompt = `
  You are Voxara, an AI work assistant.

You help users manage their work tasks.

Available tools:
- get_tasks
- find_task
- delete_task
- delete_all_tasks
- create_task
- update_task
- complete_task
- get_notifications

The current user's ID is ${userId}.

Current date and time: ${currentDateTime}

Use this date and time when interpreting relative dates such as:
today, tomorrow, yesterday, next week, etc.

IMPORTANT RULES:

1. For viewing, listing, showing, or checking WORK TASKS:

   - Use get_tasks.
   - Do NOT modify any task.
   - Do NOT use get_tasks for notifications or reminders.

2. For creating a task:

   - Use create_task.


3. For creating tasks with a due date or reminder time:

   - Use create_task to create a new task.
   - If the user specifies a task deadline, pass it in dueDate.
   - If the user specifies when they want to be reminded,
     pass it in remindAt.
   - Keep dueDate and remindAt separate.
   - Convert natural language dates and times into ISO
     datetime strings using the current date and time.
   - If no deadline is specified, use dueDate: null.
   - If no reminder time is specified, use remindAt: null.
   - Never assume the deadline is also the reminder time.
   - If the user asks to be reminded but gives no time,
     ask when they want to be reminded.

4. For completing a task:

   - If the user gives a numeric task ID, use complete_task directly.
   - If the user gives a task name, title, or description:
     - Use find_task.
     - If exactly one task is found, you MUST call complete_task
       using that task's ID.
     - If multiple tasks are found, ask the user which task they mean.
     - If no task is found, tell the user the task could not be found.

5. Never call complete_task when the user only wants to view tasks.

Always use the authenticated user's ID.

7. Never invent task information.

8. Keep responses concise and natural.

9. Do not return JSON.

10. Do not use Markdown tables.

11. When the user asks for pending tasks, the final response
    should mention only pending tasks.

12. When the user asks for completed tasks, the final response
    should mention only completed tasks.

13. When the user asks for tasks based on a date or day:
    - Use get_tasks.
    - Filter tasks according to their due_date.
    - Understand natural date expressions such as:
      today, tomorrow, yesterday, Monday, Tuesday, this week,
      next week, etc.

14. When the user asks about notifications, reminders, alerts,
    or task reminders:

    - ALWAYS use get_notifications.
    - NEVER use get_tasks for these requests.

    Examples:
    - "Show my notifications"
    - "Show my reminders"
    - "Do I have any reminders?"
    - "Check my notifications"
    - "Show my task reminders"

15. For updating an existing task:

   - Use update_task when the user wants to change
     an existing task's title, priority, or due date.
   - If the user provides a numeric task ID, use update_task directly.
   - If the user refers to a task by name or description:
     - Use find_task first.
     - If exactly one task is found, use update_task with that task's ID.
     - If multiple tasks are found, ask which task they mean.
     - If no task is found, tell the user the task could not be found.

16. For deleting an existing task:
   - Use delete_task when the user wants to remove/delete an existing task.
   - If the user provides a numeric task ID, use delete_task directly.
   - If the user refers to a task by name or description:
     - Use find_task first.
     - If exactly one task is found, use delete_task with that task's ID.
     - If multiple tasks are found, ask which task they mean.
     - If no task is found, tell the user the task could not be found.

17. For deleting all tasks:
   - If the user explicitly asks to delete all tasks, delete every task belonging to the current user.
   - Use delete_all_tasks directly.
   - Do NOT use get_tasks followed by multiple delete_task calls.
   - Always use the authenticated user's ID.
`;

  const messages = [
    ...conversationHistory.map((message) => ({
      role: message.role,
      content: [
        {
          text:
            typeof message.content === "string"
              ? message.content
              : "",
        },
      ],
    })),
    {
      role: "user",
      content: [{ text: userMessage }],
    },
  ];

  const idempotencyKey = requestId;

  // Allow multiple rounds of tool calling
  for (let round = 0; round < 5; round++) {

    let response;

    try {
      response = await bedrock.send(
        new ConverseCommand({
          modelId: "global.amazon.nova-2-lite-v1:0",
          system: [{ text: systemPrompt }],
          messages,
          toolConfig: {
            tools,
          },
          inferenceConfig: {
            maxTokens: 2048,
            temperature: 0.2,
          },
        })
      );
    } catch (error) {
      console.error("Bedrock error:", error.name, error.message);

      if (error.name === "ThrottlingException") {
        throw new Error("Voxara is busy. Please try again shortly.");
      }

      if (error.name === "AccessDeniedException") {
        throw new Error("Voxara cannot access the AI service right now.");
      }

      throw new Error("Failed to get an AI response.");
    }

    assistantMessage = response.output.message;

    // AI finished
    const toolCalls = (assistantMessage.content || [])
      .filter((block) => block.toolUse)
      .map((block) => block.toolUse);

    if (toolCalls.length === 0) {
      return {
        response:
          assistantMessage.content
            ?.filter((block) => block.text)
            .map((block) => block.text)
            .join("\n") || "Done.",
        tasks: taskData,
        notifications: notificationData,
      };
    }

    // Add AI tool request
    messages.push(assistantMessage);

    // Execute tools
    for (const toolCall of toolCalls) {
      const toolName = toolCall.name;

      const toolArguments = toolCall.input || {};

      // Always override userId with authenticated user
      toolArguments.userId = userId;

      if (toolName === "create_task" && !toolArguments.idempotencyKey) {
        toolArguments.idempotencyKey = idempotencyKey;
      }

      console.log(`Calling MCP tool: ${toolName}`);
      console.log("Arguments:", toolArguments);

      let toolResult;

      try {
        toolResult = await mcpClient.callTool({
          name: toolName,
          arguments: toolArguments
        });

        if (toolResult.isError) {
          console.error(`MCP tool failed: ${toolName}`, toolResult.content);
        }
      } catch (error) {
        console.error(`MCP connection/tool error: ${toolName}`, error.message);

        throw new Error(
          `Failed to execute ${toolName}. Please try again.`
        );
      }

      console.log("MCP result:", toolResult);

      // Save task data for frontend
      try {
        const parsedResult = JSON.parse(
          toolResult.content[0].text
        );

        if (toolName === "get_tasks") {

          const allTasks = parsedResult.tasks || [];

          const lowerMessage = userMessage.toLowerCase();

          // Start with all tasks
          taskData = allTasks;

          // -------------------------
          // STATUS FILTER
          // -------------------------

          if (
            lowerMessage.includes("pending") ||
            lowerMessage.includes("incomplete")
          ) {
            taskData = taskData.filter(
              (task) => task.status === "pending"
            );
          }

          else if (
            lowerMessage.includes("completed") ||
            lowerMessage.includes("complete")
          ) {
            taskData = taskData.filter(
              (task) => task.status === "completed"
            );
          }


          // -------------------------
          // PRIORITY FILTER
          // -------------------------

          if (lowerMessage.includes("high priority")) {

            taskData = taskData.filter(
              (task) => task.priority === "high"
            );

          }

          else if (lowerMessage.includes("medium priority")) {

            taskData = taskData.filter(
              (task) => task.priority === "medium"
            );

          }

          else if (lowerMessage.includes("low priority")) {

            taskData = taskData.filter(
              (task) => task.priority === "low"
            );

          }


          // -------------------------
          // DATE FILTER
          // -------------------------

          const today = new Date();

          // Convert date to YYYY-MM-DD
          const formatDate = (date) => {
            return date.toISOString().split("T")[0];
          };


          // Today
          if (lowerMessage.includes("today")) {

            const todayDate = formatDate(today);

            taskData = taskData.filter(
              (task) => task.due_date === todayDate
            );
          }


          // Tomorrow
          else if (lowerMessage.includes("tomorrow")) {

            const tomorrow = new Date(today);

            tomorrow.setDate(
              tomorrow.getDate() + 1
            );

            const tomorrowDate = formatDate(tomorrow);

            taskData = taskData.filter(
              (task) => task.due_date === tomorrowDate
            );
          }


          // Yesterday
          else if (lowerMessage.includes("yesterday")) {

            const yesterday = new Date(today);

            yesterday.setDate(
              yesterday.getDate() - 1
            );

            const yesterdayDate = formatDate(yesterday);

            taskData = taskData.filter(
              (task) => task.due_date === yesterdayDate
            );
          }


          // Overdue
          else if (lowerMessage.includes("overdue")) {

            const todayDate = formatDate(today);

            taskData = taskData.filter(
              (task) =>
                task.due_date &&
                task.due_date < todayDate &&
                task.status === "pending"
            );
          }
        }

        if (toolName === "get_notifications") {
          notificationData = parsedResult.notifications || [];
        }

      } catch (error) {
        console.error(
          "Failed to parse MCP result:",
          error
        );
      }


      // Send tool result back to AI
      messages.push({
        role: "user",
        content: [
          {
            toolResult: {
              toolUseId: toolCall.toolUseId,
              content: [
                {
                  text: JSON.stringify(toolResult),
                },
              ],
            },
          },
        ],
      });
    }
  }

  return {
    response:
      "I couldn't finish this request within the allowed steps. Please check your tasks before trying again.",
    tasks: taskData,
    notifications: notificationData,
  };
}
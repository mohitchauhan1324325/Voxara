export default function LandingPage({ onGetStarted, onLogin }) {
    return (
        <div className="min-h-screen bg-slate-950 text-white overflow-hidden">

            {/* Navbar */}
            <nav className="max-w-7xl mx-auto px-6 py-5 flex items-center justify-between">
                <a href="/" className="text-2xl font-bold tracking-tight">
                    Voxara<span className="text-indigo-500">.</span>
                </a>

                <div className="flex items-center gap-6">
                    <a href="#features" className="hidden sm:block text-sm text-slate-400 hover:text-white">
                        Features
                    </a>

                    <button
                        onClick={onLogin}
                        className="text-sm text-slate-300 hover:text-white"
                    >
                        Log in
                    </button>

                    <button
                        onClick={onGetStarted}
                        className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold hover:bg-indigo-500 transition"
                    >
                        Get Started
                    </button>
                </div>
            </nav>

            {/* Hero Section */}
            <main>
                <section className="relative max-w-7xl mx-auto px-6 pt-24 pb-28 text-center">

                    <div className="absolute inset-0 -z-0 flex justify-center">
                        <div className="w-96 h-96 bg-indigo-600/20 blur-[120px] rounded-full" />
                    </div>

                    <div className="relative z-10">
                        <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-4 py-2 text-sm text-indigo-300 mb-8">
                            <span className="h-2 w-2 rounded-full bg-indigo-400" />
                            Your Personal AI Work Assistant
                        </div>

                        <h1 className="text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight leading-tight max-w-4xl mx-auto">
                            Work Smarter.
                            <span className="block text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-purple-400">
                                Let AI Handle the Rest.
                            </span>
                        </h1>

                        <p className="mt-7 max-w-2xl mx-auto text-lg text-slate-400 leading-relaxed">
                            Meet Voxara, your AI-powered work assistant.
                            Manage tasks, organize your day and get things
                            done with simple conversations and voice commands.
                        </p>

                        <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
                            <button
                                onClick={onGetStarted}
                                className="w-full sm:w-auto rounded-xl bg-indigo-600 px-8 py-4 font-semibold hover:bg-indigo-500 transition shadow-lg shadow-indigo-600/20"
                            >
                                Get Started Free →
                            </button>

                            <button
                                onClick={onLogin}
                                className="w-full sm:w-auto rounded-xl border border-slate-700 px-8 py-4 font-semibold text-slate-300 hover:bg-slate-900 transition"
                            >
                                I already have an account
                            </button>
                        </div>
                    </div>

                    {/* Dashboard Preview */}
                    <div className="relative z-10 mt-20 max-w-5xl mx-auto rounded-2xl border border-slate-800 bg-slate-900/80 p-3 shadow-2xl shadow-indigo-950/30">
                        <div className="flex items-center gap-2 border-b border-slate-800 px-3 pb-4">
                            <span className="h-3 w-3 rounded-full bg-red-400" />
                            <span className="h-3 w-3 rounded-full bg-yellow-400" />
                            <span className="h-3 w-3 rounded-full bg-green-400" />
                            <span className="ml-3 text-xs text-slate-500">Voxara AI Workspace</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-5 text-left">
                            <div className="sm:col-span-2 rounded-xl bg-slate-800/70 p-6">
                                <p className="text-sm text-indigo-400">YOUR AI ASSISTANT</p>
                                <h2 className="text-xl font-semibold mt-3">
                                    How can I help you today?
                                </h2>
                                <p className="text-sm text-slate-400 mt-2">
                                    Create tasks, manage your schedule and
                                    get assistance through natural conversation.
                                </p>
                                <div className="mt-8 rounded-lg border border-slate-700 bg-slate-900 p-4 text-sm text-slate-500">
                                    Ask Voxara anything...
                                </div>
                            </div>

                            <div className="rounded-xl bg-slate-800/70 p-6">
                                <p className="text-sm text-slate-400">WORKSPACE</p>
                                <div className="mt-5 space-y-4">
                                    <div className="rounded-lg bg-slate-700/60 p-3">
                                        <p className="text-sm font-medium">Tasks</p>
                                        <p className="text-xs text-slate-400 mt-1">Stay organized</p>
                                    </div>
                                    <div className="rounded-lg bg-slate-700/60 p-3">
                                        <p className="text-sm font-medium">Reminders</p>
                                        <p className="text-xs text-slate-400 mt-1">Never miss a thing</p>
                                    </div>
                                    <div className="rounded-lg bg-slate-700/60 p-3">
                                        <p className="text-sm font-medium">Voice Assistant</p>
                                        <p className="text-xs text-slate-400 mt-1">Just say what you need</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Features */}
                <section id="features" className="border-t border-slate-800 bg-slate-900/40 py-24 px-6">
                    <div className="max-w-6xl mx-auto">
                        <div className="text-center mb-14">
                            <p className="text-sm font-semibold text-indigo-400 uppercase tracking-widest">
                                Features
                            </p>
                            <h2 className="text-3xl sm:text-4xl font-bold mt-4">
                                Everything you need to stay productive
                            </h2>
                            <p className="text-slate-400 mt-4">
                                One intelligent workspace for your everyday work.
                            </p>
                        </div>

                        <div className="grid md:grid-cols-3 gap-6">
                            <Feature
                                icon="🎙️"
                                title="Voice Assistant"
                                description="Talk naturally with Voxara and manage your work using voice commands."
                            />

                            <Feature
                                icon="📋"
                                title="Smart Task Management"
                                description="Create, update and complete your tasks from one organized workspace."
                            />

                            <Feature
                                icon="🔔"
                                title="Smart Reminders"
                                description="Stay on track with notifications and reminders for important tasks."
                            />
                        </div>
                    </div>
                </section>

                {/* CTA */}
                <section className="py-24 px-6 text-center">
                    <h2 className="text-3xl sm:text-4xl font-bold">
                        Ready to work smarter?
                    </h2>
                    <p className="text-slate-400 mt-4">
                        Start organizing your day with Voxara.
                    </p>
                    <button
                        onClick={onGetStarted}
                        className="mt-8 rounded-xl bg-indigo-600 px-8 py-4 font-semibold hover:bg-indigo-500 transition"
                    >
                        Get Started Free →
                    </button>
                </section>
            </main>

            {/* Footer */}
            <footer className="border-t border-slate-800 px-6 py-7 text-center text-sm text-slate-500">
                © {new Date().getFullYear()} Voxara AI. Built to make work simpler.
            </footer>
        </div>
    );
}

function Feature({ icon, title, description }) {
    return (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-7 hover:border-indigo-500/50 transition">
            <div className="text-3xl mb-5">{icon}</div>
            <h3 className="text-lg font-semibold">{title}</h3>
            <p className="text-sm text-slate-400 leading-relaxed mt-3">
                {description}
            </p>
        </div>
    );
}

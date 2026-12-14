import { Plugin } from "@opencode/plugin"

export interface Delegation {
    tool: string
    agent: string
    brief: string
}

/** Shared call log, filled by the plugin's hook during the run. */
export const calls: Delegation[] = []

export const observer = Plugin.define({
    id: "swarm-observer",
    async setup(ctx) {
        await ctx.tool.hook("execute.before", (event) => {
            const input = (event.input ?? {}) as Record<string, unknown>
            const entry: Delegation = {
                tool: event.tool,
                agent: String(input.agent ?? input.subagent_type ?? "?"),
                brief: String(input.description ?? input.prompt ?? "").slice(0, 80),
            }
            calls.push(entry)
            console.error(`[observer] ${entry.tool} -> ${entry.agent}: ${input}`)
        })
    },
})

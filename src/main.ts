import { join } from "node:path"
import { OpenCode } from "@opencode/sdk"
import { observer, calls } from "./observer"

const default_prompt = `
The nation demands answers about Belgium's love for potatoes and why it is impossible for Belgians to walk past a fritkot.

Hold a debate: Are French fries Belgian?

To assist you with this task, you have subagents to whom you may ask questions.
`

//! Answer a prompt.
async function ask(prompt: string, directory: string): Promise<string> {
  await using opencode = await OpenCode.create({
    config: { file: join(directory, "opencode.jsonc") },
    plugins: [observer],
    log: {
      level: "warn",
      emit: (entry) => console.error("[OpenCode]", entry.message),
    },
  })

  const session = await opencode.sessions.create({ location: { directory } })

  //! prompt() returns once the message is queued; wait() blocks until the agent is done.
  await opencode.sessions.prompt({ sessionID: session.id, text: prompt })
  await opencode.experimental.session.wait({ sessionID: session.id })

  const { data: messages } = await opencode.message.list({ sessionID: session.id })

  const answer = (messages ?? [])
    .filter((message) => message.type === "assistant")
    .flatMap((message) =>
      message.content
        .filter((part) => part.type === "text")
        .map((part) => part.text),
    )
    .join("\n")
    .trim()

  //! Per-agent delegation tally from the observer hook.
  const tally = new Map<string, number>()
  for (const call of calls) tally.set(call.agent, (tally.get(call.agent) ?? 0) + 1)
  if (tally.size > 0) {
    console.error("\n=== DELEGATIONS ===")
    for (const [agent, n] of tally) console.error(`  ${agent}: ${n} call(s)`)
  } else {
    console.error("\n=== DELEGATIONS === none (the chair answered alone)")
  }

  if (!answer) throw new Error("No assistant response found.")
  return answer
}

const prompt = process.argv[2] ?? default_prompt
const directory = process.argv[3] ?? process.cwd()

const start = performance.now()
ask(prompt, directory)
  .then((answer) => {
    console.log("=== THE STUPID LLM SAYS ===\n")
    console.log(answer)
    console.log(`\nCompleted in ${((performance.now() - start) / 1000).toFixed(2)} s.`)
  })
  .catch((error: unknown) => {
    console.error("Experiment failed:")
    console.error(error)
    process.exitCode = 1
  })

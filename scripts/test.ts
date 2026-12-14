
import { spawn } from "node:child_process"
import { mkdir, rename, rm } from "node:fs/promises"
import { homedir } from "node:os"
import { join } from "node:path"

//! Hash function.
async function checksum(path: string): Promise<string> {
    const hash = new Bun.CryptoHasher("sha256")
    for await (const chunk of Bun.file(path).stream()) hash.update(chunk)
    return hash.digest("hex")
}

//! Cache directory for models.
const cache_dir = join(join(homedir(), ".cache"), "tiny-opencode-lab");
await mkdir(cache_dir, { recursive: true })

//! Download the GGUF file.
const model_name = "Qwen2.5-1.5B-Instruct-Q4_K_M"
const model_url = `https://huggingface.co/lmstudio-community/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/${model_name}.gguf`
const model_path = join(cache_dir, `${model_name}.gguf`)
const sha256 = "43cc0338d9a85cec628a3855e408131ca1b58f9643b03c7ec347646074106d92"

if (await Bun.file(model_path).exists() && await checksum(model_path) !== sha256) {
    console.log("Removing the old model...")
    await rm(model_path, { force: true })
}

if (!await Bun.file(model_path).exists()) {
    console.log("Downloading model...")
    const response = await fetch(model_url)
    if (!response.ok) throw new Error(`Download of ${model_name} from ${model_url} failed with:\n${response.status}`)

    const temporary = `${model_path}.part`
    try {
        await Bun.write(temporary, response)
        if (await checksum(temporary) !== sha256)
            throw new Error(`Model checksum mismatch (got ${await checksum(temporary)}`)
        await rename(temporary, model_path)
    } finally {
        await rm(temporary, { force: true })
    }
}

//! Spawn the llama.cpp server.
const server = Bun.spawn([
    "llama-server",
    "--model", model_path,
    "--alias", model_name,
    "--jinja",
    //! Enable flash attention.
    "--flash-attn", "on",
    //! Must match the limit.context setting in opencode.jsons.
    "--ctx-size", "8192",
    //! Must match the limit.output setting in opencode.jsonc.
    "--n-predict", "1024",
    "--host", "127.0.0.1",
    "--port", "8080",
    "--threads", "4",
    "--offline",
    "--log-file", "llama-server.log",
    "--log-colors", "off",
], { stdout: "inherit", stderr: "inherit" })

//! Wait for the server to be up and ready.
try {
    console.log("Starting llama-server...")

    let ready = false
    for (let i = 0; i < 1200; i++) {
        if (server.exitCode !== null) throw new Error("llama-server exited")

        if ((await fetch("http://127.0.0.1:8080/health").catch(() => null))?.ok) {
            ready = true
            break
        }

        await Bun.sleep(500)
    }

    if (!ready) throw new Error("llama-server startup timed out")

    console.log("Running experiment...\n")

    //! Launch a prompt.
    const client = Bun.spawn(
        [process.execPath, "run", "src/main.ts"],
        { stdout: "inherit", stderr: "inherit" },
    )

    const exitCode = await client.exited

    if (exitCode !== 0) throw new Error(`Experiment exited with code ${exitCode}`)
} finally {
    server.kill()
    await server.exited
}

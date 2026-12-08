import assert from "node:assert/strict";
import { mkdtemp, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { chromium } from "playwright";

const extension = resolve("dist");
const profile = await mkdtemp(join(tmpdir(), "ytmv-browser-"));
await mkdir("artifacts", { recursive: true });
const context = await chromium.launchPersistentContext(profile, {
    headless: true,
    channel: "chromium",
    ignoreDefaultArgs: ["--disable-extensions"],
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
        ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}),
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    viewport: { width: 1280, height: 900 }
});
context.setDefaultTimeout(10000);

let diagnosticPage;
let diagnosticWorker;
try {
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    diagnosticWorker = worker;
    await worker.evaluate(() => {
        globalThis.fixtureRequests = [];
        globalThis.fetch = async input => {
            const url = new URL(String(input));
            if (url.origin !== "https://lrclib.net") throw new Error("Unexpected external request");
            globalThis.fixtureRequests.push(url.toString());
            const title = url.searchParams.get("track_name") ?? url.searchParams.get("q") ?? "";
            if (title.includes("Unavailable")) return Response.json([]);
            if (title.includes("Failure")) return new Response("Unavailable", { status: 500 });
            return Response.json([
                { id: 1, trackName: "Haifisch", artistName: "Rammstein", albumName: "Studio", duration: 228,
                    instrumental: false, plainLyrics: null, syncedLyrics: '[00:10]Linha um\n[00:20]<img src=x onerror=alert(1)>' },
                { id: 2, trackName: "Haifisch", artistName: "Rammstein", albumName: "Alternativa", duration: 200,
                    instrumental: false, plainLyrics: null, syncedLyrics: '[00:10]Versão alternativa' }
            ]);
        };
    });
    const page = context.pages()[0] ?? await context.newPage();
    diagnosticPage = page;
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => {
        if (message.text().includes("Lyrics")) console.log("browser:", message.text());
    });
    await page.addInitScript(() => window.addEventListener("message", event => {
        if (event.data?.source === "ytmv-player-v1") window.fixtureLastMessage = event.data;
    }));
    await page.route("https://music.youtube.com/**", route => route.fulfill({
        contentType: "text/html", body: `<!doctype html><html lang="pt-BR"><meta charset="utf-8">
        <title>Player de teste — YouTube Music Video Lyrics</title>
        <style>body{background:#101010;color:white;font:16px Arial;margin:40px}
        ytmusic-player{display:block;position:relative;width:960px}#movie_player{z-index:1;position:relative;width:960px;height:600px;background:#242424}
        video{width:100%;height:100%}ytmusic-player-bar{display:block;margin-top:20px}</style>
        <h1>YouTube Music · teste da extensão</h1>
        <ytmusic-player><div id="movie_player"><video></video></div><div id="native-player-overlay" style="position:absolute;inset:0;z-index:2;pointer-events:auto"></div></ytmusic-player>
        <ytmusic-player-bar><span class="title">Haifisch</span>
        <span class="byline"><a href="/channel/UCfixture">Rammstein</a> • Studio</span></ytmusic-player-bar>
        <script>
        window.fixtureData={video_id:'Haifisch001',title:'Haifisch',author:'Rammstein'};
        document.querySelector('#movie_player').getVideoData=()=>window.fixtureData;
        // Use a real media timeline: JS property overrides in MAIN are not
        // visible to the extension's isolated world.
        const bytes=new Uint8Array(44+8000*300);bytes.fill(128,44);
        const wav=new DataView(bytes.buffer);
        const label=(at,text)=>[...text].forEach((c,i)=>wav.setUint8(at+i,c.charCodeAt(0)));
        label(0,'RIFF');wav.setUint32(4,bytes.length-8,true);label(8,'WAVE');label(12,'fmt ');
        wav.setUint32(16,16,true);wav.setUint16(20,1,true);wav.setUint16(22,1,true);
        wav.setUint32(24,8000,true);wav.setUint32(28,8000,true);wav.setUint16(32,1,true);
        wav.setUint16(34,8,true);label(36,'data');wav.setUint32(40,bytes.length-44,true);
        const media=document.querySelector('video');
        media.addEventListener('loadedmetadata',()=>{media.currentTime=11;},{once:true});
        media.src=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));
        navigator.mediaSession.metadata=new MediaMetadata({title:'Haifisch',artist:'Rammstein',album:'Studio'});
        </script></html>`
    }));
    const overlay = page.locator("#youtube-music-video-lyrics-overlay");
    const controls = page.locator("#youtube-music-video-lyrics-controls");
    const waitForText = async expected => {
        await page.waitForFunction(text => document.querySelector("#youtube-music-video-lyrics-overlay")?.textContent === text, expected);
    };
    await page.goto("https://music.youtube.com/watch?v=Haifisch001");
    await waitForText("Linha um");
    assert.equal(await controls.count(), 1);
    assert.equal(await controls.evaluate(element => element.matches(":popover-open")), true);
    const hit = await page.getByRole("button", { name: "Ativar ou desativar legendas", exact: true }).evaluate(button => {
        const rect = button.getBoundingClientRect();
        return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === button;
    });
    assert.equal(hit, true, "The CC button must receive pointer events above the native overlay");
    await page.getByRole("button", { name: "Ativar ou desativar legendas", exact: true }).click();
    assert.equal(await overlay.isVisible(), false);
    await page.getByRole("button", { name: "Ativar ou desativar legendas", exact: true }).click();
    await overlay.waitFor({ state: "visible" });
    console.log("PASS: extensão MV3 carregada; MAIN → conteúdo → worker; CC ativa e desativa.");

    await page.evaluate(() => {
        window.fixtureNativeClicks = 0;
        document.querySelector("#native-player-overlay").addEventListener("click", () => fixtureNativeClicks++);
    });
    await page.locator("#native-player-overlay").click({ position: { x: 700, y: 300 } });
    assert.equal(await page.evaluate(() => fixtureNativeClicks), 1, "The popover backdrop must not block native player clicks");
    await page.evaluate(() => document.querySelector("ytmusic-player").requestFullscreen());
    await page.waitForFunction(() => document.querySelector("#youtube-music-video-lyrics-controls")?.parentElement === document.fullscreenElement);
    await page.getByRole("button", { name: "Ativar ou desativar legendas", exact: true }).click();
    assert.equal(await overlay.isVisible(), false);
    await page.getByRole("button", { name: "Ativar ou desativar legendas", exact: true }).click();
    await overlay.waitFor({ state: "visible" });
    await page.evaluate(() => document.exitFullscreen());
    await page.waitForFunction(() => document.querySelector("#youtube-music-video-lyrics-controls")?.parentElement === document.body);
    await page.setViewportSize({ width: 1100, height: 1000 });
    await page.waitForFunction(() => {
        const controls = document.querySelector("#youtube-music-video-lyrics-controls").getBoundingClientRect();
        const player = document.querySelector("#movie_player").getBoundingClientRect();
        return Math.abs(controls.top - player.top - 106) < 1;
    });
    console.log("PASS: CC recebe cliques acima da camada nativa, permite cliques no player e funciona em tela cheia e após resize.");

    await page.getByRole("button", { name: "Configurações de legendas", exact: true }).click();
    await page.getByRole("button", { name: "Ajustar sincronização", exact: true }).click();
    await page.getByRole("button", { name: "Adiantar legenda", exact: true }).filter({ hasText: "+1" }).click();
    await page.evaluate(() => { document.querySelector("video").currentTime = 19; });
    await waitForText("<img src=x onerror=alert(1)>");
    assert.equal(await overlay.locator("img").count(), 0);
    await page.getByRole("button", { name: "Personalizar legendas", exact: true }).click();
    await page.getByRole("slider", { name: "Tamanho da fonte", exact: true }).evaluate(input => {
        input.value = "42"; input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    assert.equal(await overlay.evaluate(element => getComputedStyle(element).fontSize), "42px");
    console.log("PASS: ajuste por vídeo, avanço de tempo, aparência e texto sem interpretar HTML.");

    await page.getByRole("button", { name: "Gerenciar letras", exact: true }).click();
    await page.getByRole("button").filter({ hasText: "Alternativa" }).click();
    await waitForText("Versão alternativa");
    await page.reload();
    await waitForText("Versão alternativa");
    assert.equal(await overlay.evaluate(element => getComputedStyle(element).fontSize), "42px");
    const stored = await worker.evaluate(async () => chrome.storage.local.get(["trackOffsets", "lyricsSelections"]));
    assert.equal(stored.trackOffsets["youtube:video:Haifisch001"], 1);
    assert.equal(stored.lyricsSelections["youtube:video:Haifisch001"], 2);
    console.log("PASS: seleção manual, aparência e sincronização sobrevivem ao recarregamento.");

    await page.evaluate(() => document.querySelector("#movie_player").classList.add("ad-showing"));
    await controls.waitFor({ state: "detached" });
    assert.equal(await overlay.count(), 0);
    await page.evaluate(() => document.querySelector("#movie_player").classList.remove("ad-showing"));
    await waitForText("Versão alternativa");
    await page.evaluate(() => history.pushState({}, "", "/watch?v=OtherPage01"));
    await waitForText("Versão alternativa");
    assert.equal(await controls.count(), 1);
    console.log("PASS: anúncios suspendem as legendas; navegar mantém o ID do vídeo em reprodução.");

    await page.getByRole("button", { name: "Configurações de legendas", exact: true }).click();
    await page.getByRole("button", { name: "Gerenciar letras", exact: true }).click();
    await page.evaluate(() => {
        fixtureData = { video_id: "Missing0001", title: "Unavailable", author: "Rammstein" };
        document.querySelector("ytmusic-player-bar .title").textContent = "Unavailable";
        navigator.mediaSession.metadata = new MediaMetadata({ title: "Unavailable", artist: "Rammstein", album: "Studio" });
    });
    await page.getByText("Nenhuma letra compatível", { exact: true }).waitFor();
    assert.equal(await overlay.isVisible(), false);
    await page.evaluate(() => {
        fixtureData.title = "Failure";
        document.querySelector("ytmusic-player-bar .title").textContent = "Failure";
        navigator.mediaSession.metadata = new MediaMetadata({ title: "Failure", artist: "Rammstein", album: "Studio" });
    });
    await page.getByText("Erro ao buscar letras", { exact: true }).waitFor();
    await page.getByText("LRCLIB HTTP 500", { exact: true }).waitFor();
    assert.equal(await overlay.isVisible(), false);
    assert.deepEqual(errors, []);
    await page.screenshot({ path: "artifacts/browser-preview.png" });
    console.log("PASS: troca de faixa e correção de título no mesmo ID removem a letra anterior; erros ficam visíveis.");
    console.log("6 grupos de verificações passaram no Chromium com extensão real e provedor simulado.");
} catch (error) {
    console.error("Browser diagnostics:", await diagnosticPage?.evaluate(() => ({
        title: document.querySelector("ytmusic-player-bar .title")?.textContent,
        metadata: navigator.mediaSession?.metadata?.title,
        duration: document.querySelector("video")?.duration,
        message: window.fixtureLastMessage,
        overlay: document.querySelector("#youtube-music-video-lyrics-overlay")?.outerHTML,
        controls: document.querySelector("#youtube-music-video-lyrics-controls")?.textContent
    })));
    console.error("Worker requests:", await diagnosticWorker?.evaluate(() => globalThis.fixtureRequests));
    throw error;
} finally {
    await context.close();
}

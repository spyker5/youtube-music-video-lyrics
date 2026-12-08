import { getOverlayContainer } from "./player";

import { settings } from "./settings";
import { createAppearancePanel } from "./appearance";
import { createLyricsPanel } from "./lyrics-panel";

interface ControlsCallbacks {
    toggle: () => void;
    getOffset: () => number;
    setOffset: (seconds: number) => void;
    resetOffset: () => void;
    selectLyrics: (id: number | null) => void;
    refreshLyrics: () => void;
}

let root: HTMLDivElement | null = null;
let panel: HTMLDivElement | null = null;
let ccButton: HTMLButtonElement | null = null;
let offsetLabel: HTMLDivElement | null = null;

let callbacks: ControlsCallbacks | null = null;

let lyricsPanel: HTMLDivElement | null = null;

function refreshLyricsPanel(): void {
    lyricsPanel?.dispatchEvent(
        new Event("lyrics-panel-refresh")
    );
}

const AUTO_HIDE_DELAY = 3000;

let hideTimer: number | null = null;
let activeContainer: HTMLElement | null = null;
let positionObserver: ResizeObserver | null = null;
let layerStyles: HTMLStyleElement | null = null;

function positionControls(): void {
    if (!root || !activeContainer) return;

    const rect = activeContainer.getBoundingClientRect();
    const visible = activeContainer.isConnected && rect.width > 0 && rect.height > 0 &&
        rect.bottom > 0 && rect.right > 0 && rect.top < innerHeight && rect.left < innerWidth &&
        getComputedStyle(activeContainer).visibility !== "hidden";
    root.style.visibility = visible ? "visible" : "hidden";
    if (!visible) return;

    // A fixed top-layer control escapes the player's stacking contexts and
    // native click overlay. Keep its coordinates anchored to the video.
    const top = Math.max(8, rect.top + Math.min(106, Math.max(8, rect.height - 60)));
    root.style.top = `${top}px`;
    root.style.left = `${Math.max(8, Math.min(rect.left + 16, innerWidth - 100))}px`;
    if (panel) {
        panel.style.maxHeight = `${Math.max(80, Math.min(480, innerHeight - top - 64))}px`;
    }

    const fullscreen = document.fullscreenElement;
    const host = fullscreen instanceof HTMLElement && !(fullscreen instanceof HTMLVideoElement)
        ? fullscreen : document.body;
    if (root.parentElement !== host) host.appendChild(root);
    if (typeof root.showPopover === "function" && !root.matches(":popover-open")) {
        root.showPopover();
    }
}

function cancelAutoHide(): void {
    if (hideTimer !== null) {
        window.clearTimeout(hideTimer);
        hideTimer = null;
    }
}

function showControls(): void {
    if (!root) return;

    root.style.opacity = "1";
    root.style.pointerEvents = "auto";

    cancelAutoHide();

    if (panel && panel.style.display !== "none") {
        return;
    }

    hideTimer = window.setTimeout(() => {
        if (!root) return;
        if (root.matches(":hover, :focus-within")) return;

        root.style.opacity = "0";
        root.style.pointerEvents = "none";
    }, AUTO_HIDE_DELAY);
}

function handlePointerMove(event: PointerEvent): void {
    if (!activeContainer || !root) return;

    const rect = activeContainer.getBoundingClientRect();

    const insideVideo =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;

    if (insideVideo) {
        showControls();
    }
}

function createButton(
    text: string,
    title: string,
    action: () => void
): HTMLButtonElement {
    const button = document.createElement("button");

    button.type = "button";
    button.textContent = text;
    button.title = title;

    button.setAttribute("aria-label", title);

    Object.assign(button.style, {
        background: "rgba(20, 20, 20, 0.9)",
        color: "#ffffff",
        border: "1px solid rgba(255,255,255,0.15)",
        borderRadius: "6px",
        padding: "8px 12px",
        fontSize: "13px",
        fontWeight: "600",
        cursor: "pointer",
        transition: "background 0.15s"
    });

    button.addEventListener("mouseenter", () => {
        button.style.background = "#404040";
    });

    button.addEventListener("mouseleave", () => {
        button.style.background = "rgba(20, 20, 20, 0.9)";
    });

    button.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();

        action();
        refreshControls();
    });

    return button;
}

export function refreshControls(): void {
    if (ccButton) {
        ccButton.style.color = settings.enabled
            ? "#ff6262"
            : "#b3b3b3";

        ccButton.style.borderColor = settings.enabled
            ? "#ff6262"
            : "rgba(255,255,255,0.15)";

        ccButton.setAttribute(
            "aria-pressed",
            String(settings.enabled)
        );
    }

    if (offsetLabel && callbacks) {
        const value = callbacks.getOffset();

        offsetLabel.textContent =
            `${value > 0 ? "+" : ""}${value.toFixed(1)} s`;
    }
}

export function removeControls(): void {
    cancelAutoHide();
    positionObserver?.disconnect();
    positionObserver = null;
    window.removeEventListener("resize", positionControls);
    document.removeEventListener("scroll", positionControls, true);
    document.removeEventListener("fullscreenchange", positionControls);
    layerStyles?.remove();
    layerStyles = null;

    document.removeEventListener(
        "pointermove",
        handlePointerMove,
        true
    );

    document.removeEventListener(
        "video-lyrics-state-change",
        refreshLyricsPanel
    );

    lyricsPanel = null;

    activeContainer = null;

    root?.remove();

    root = null;
    panel = null;
    ccButton = null;
    offsetLabel = null;
    callbacks = null;
}

export function createControls(
    video: HTMLVideoElement,
    actions: ControlsCallbacks
): void {
    const container = getOverlayContainer(video);

    if (!container) return;

    if (root?.isConnected && activeContainer === container) {
        callbacks = actions;
        positionControls();
        refreshControls();
        return;
    }

    removeControls();

    callbacks = actions;

    root = document.createElement("div");
    root.id = "youtube-music-video-lyrics-controls";
    root.setAttribute("role", "group");
    root.setAttribute("aria-label", "Controles de letras do vídeo");
    if (typeof root.showPopover === "function") root.setAttribute("popover", "manual");

    Object.assign(root.style, {
        position: "fixed",
        inset: "auto",
        margin: "0",
        padding: "0",
        border: "0",
        background: "transparent",
        overflow: "visible",
        zIndex: "2147483647",
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        gap: "8px",
        fontFamily: "Arial, sans-serif",
        pointerEvents: "auto",
        opacity: "1",
        transition: "opacity 0.25s ease-in-out",
    });

    root.addEventListener("click", event => {
        event.stopPropagation();
    });

    root.addEventListener("dblclick", event => {
        event.stopPropagation();
    });
    for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "keydown", "keyup"]) {
        root.addEventListener(type, event => event.stopPropagation());
    }

    const toolbar = document.createElement("div");

    Object.assign(toolbar.style, {
        display: "flex",
        gap: "6px"
    });

    ccButton = createButton(
        "CC",
        "Ativar ou desativar legendas",
        () => callbacks?.toggle()
    );

    const settingsButton = createButton(
        "⚙",
        "Configurações de legendas",
        () => {
            if (!panel) return;

            const opened = panel.style.display !== "none";

            panel.style.display = opened
                ? "none"
                : "flex";

            settingsButton.setAttribute(
                "aria-expanded",
                String(!opened)
            );
            showControls();
        }
    );

    settingsButton.setAttribute("aria-expanded", "false");

    toolbar.append(ccButton, settingsButton);

    panel = document.createElement("div");

    Object.assign(panel.style, {
        display: "none",
        flexDirection: "column",
        gap: "12px",
        width: "290px",
        maxHeight: "min(65vh, 480px)",
        overflowY: "auto",
        maxWidth: "80vw",
        background: "rgba(18,18,18,0.97)",
        color: "#ffffff",
        padding: "16px",
        borderRadius: "10px",
        boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
        border: "1px solid rgba(255,255,255,0.12)",
        boxSizing: "border-box"
    });

    const heading = document.createElement("div");

    heading.textContent = "YouTube Music · Letras";

    Object.assign(heading.style, {
        fontSize: "16px",
        fontWeight: "700"
    });

    const description = document.createElement("div");

    description.textContent = "Sincronização da legenda";

    Object.assign(description.style, {
        color: "#b3b3b3",
        fontSize: "12px",
        textAlign: "center"
    });

    offsetLabel = document.createElement("div");

    Object.assign(offsetLabel.style, {
        color: "#ff6262",
        fontSize: "28px",
        fontWeight: "700",
        textAlign: "center"
    });

    const offsetButtons = document.createElement("div");

    Object.assign(offsetButtons.style, {
        display: "grid",
        gridTemplateColumns: "repeat(4, 1fr)",
        gap: "4px"
    });

    for (const delta of [-1, -0.1, 0.1, 1]) {
        const text = delta > 0
            ? `+${delta}`
            : String(delta);

        const button = createButton(
            text,
            delta < 0
                ? "Atrasar legenda"
                : "Adiantar legenda",
            () => {
                if (!callbacks) return;

                const next = callbacks.getOffset() + delta;

                callbacks.setOffset(
                    Math.round(next * 10) / 10
                );
            }
        );

        button.style.padding = "8px 4px";

        offsetButtons.appendChild(button);
    }

    const resetButton = createButton(
        "Restaurar sincronização",
        "Remover ajuste individual",
        () => callbacks?.resetOffset()
    );

    const footer = document.createElement("div");

    footer.textContent = "Ajuste salvo por vídeo";

    Object.assign(footer.style, {
        color: "#777777",
        fontSize: "11px",
        textAlign: "center"
    });

const tabs = document.createElement("div");

Object.assign(tabs.style, {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: "4px",
    paddingBottom: "10px",
    borderBottom: "1px solid #333333"
});

const appearancePanel = createAppearancePanel();

const syncPanel = document.createElement("div");

Object.assign(syncPanel.style, {
    display: "flex",
    flexDirection: "column",
    gap: "12px"
});

syncPanel.append(
    description,
    offsetLabel,
    offsetButtons,
    resetButton,
    footer
);

const lyricsContent = createLyricsPanel({
    select: id => callbacks?.selectLyrics(id),
    refresh: () => callbacks?.refreshLyrics()
});

lyricsPanel = lyricsContent;

document.addEventListener(
    "video-lyrics-state-change",
    refreshLyricsPanel
);

function selectTab(
    tab: "appearance" | "sync" | "lyrics"
): void {
    const panels = {
        appearance: appearancePanel,
        sync: syncPanel,
        lyrics: lyricsContent
    };

    const buttons = {
        appearance: appearanceButton,
        sync: syncButton,
        lyrics: lyricsButton
    };

    for (const key of [
        "appearance",
        "sync",
        "lyrics"
    ] as const) {
        const active = key === tab;

        panels[key].style.display =
            active ? "flex" : "none";

        buttons[key].style.color =
            active ? "#ff6262" : "#b3b3b3";

        buttons[key].style.borderColor =
            active ? "#ff6262" : "#333333";
    }

    if (tab === "lyrics") {
        refreshLyricsPanel();
    }
}

const appearanceButton = createButton(
    "Visual",
    "Personalizar legendas",
    () => selectTab("appearance")
);

const syncButton = createButton(
    "Sync",
    "Ajustar sincronização",
    () => selectTab("sync")
);

const lyricsButton = createButton(
    "Letras",
    "Gerenciar letras",
    () => selectTab("lyrics")
);

tabs.append(
    appearanceButton,
    syncButton,
    lyricsButton
);

panel.append(
    heading,
    tabs,
    appearancePanel,
    syncPanel,
    lyricsContent
);

selectTab("appearance");



    root.append(toolbar, panel);
document.body.appendChild(root);

layerStyles = document.createElement("style");
layerStyles.textContent = "#youtube-music-video-lyrics-controls::backdrop { pointer-events: none !important; background: transparent !important; }";
document.head.appendChild(layerStyles);

activeContainer = container;
positionObserver = new ResizeObserver(positionControls);
positionObserver.observe(container);
window.addEventListener("resize", positionControls);
document.addEventListener("scroll", positionControls, true);
document.addEventListener("fullscreenchange", positionControls);
positionControls();

document.addEventListener(
    "pointermove",
    handlePointerMove,
    true
);

root.addEventListener("focusin", showControls);
root.addEventListener("pointerenter", cancelAutoHide);
root.addEventListener("pointerleave", showControls);

refreshControls();
showControls();
}

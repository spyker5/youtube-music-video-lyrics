
import { getLyricsState } from "./lyrics";
import { getCurrentTrack } from "./player";
import { getLyricsSelection } from "./settings";

interface LyricsPanelCallbacks {
    select: (id: number | null) => void;
    refresh: () => void;
}

function formatDuration(seconds: number): string {
    const total = Math.round(seconds);
    const minutes = Math.floor(total / 60);
    const remaining = total % 60;

    return `${minutes}:${String(remaining).padStart(2, "0")}`;
}

export function createLyricsPanel(
    actions: LyricsPanelCallbacks
): HTMLDivElement {
    const root = document.createElement("div");

    Object.assign(root.style, {
        display: "flex",
        flexDirection: "column",
        gap: "10px"
    });

    function createText(
        text: string,
        color = "#ffffff",
        size = "12px"
    ): HTMLDivElement {
        const element = document.createElement("div");

        element.textContent = text;
        element.style.color = color;
        element.style.fontSize = size;

        return element;
    }

    function createButton(
        text: string,
        action: () => void
    ): HTMLButtonElement {
        const button = document.createElement("button");

        button.type = "button";
        button.textContent = text;

        Object.assign(button.style, {
            background: "#282828",
            color: "#ffffff",
            border: "1px solid #444444",
            borderRadius: "6px",
            padding: "10px",
            fontSize: "12px",
            cursor: "pointer",
            textAlign: "left"
        });

        button.addEventListener("click", event => {
            event.preventDefault();
            event.stopPropagation();

            action();
        });

        return button;
    }

    function render(): void {
        root.replaceChildren();

        const state = getLyricsState();
        const track = getCurrentTrack();

        const savedId = track
            ? getLyricsSelection(track.uri)
            : undefined;

        const statusText = {
            idle: "Aguardando videoclipe",
            loading: "Buscando letras...",
            available: "Letra sincronizada disponível",
            unavailable: "Nenhuma letra compatível",
            error: "Erro ao buscar letras"
        };

        const statusColor = {
            idle: "#b3b3b3",
            loading: "#b3b3b3",
            available: "#ff6262",
            unavailable: "#e5b849",
            error: "#ff6464"
        };

        const title = createText(
            track?.title || "Nenhuma música",
            "#ffffff",
            "14px"
        );

        title.style.fontWeight = "700";

        root.append(
            title,
            createText(track?.artist || "", "#b3b3b3"),
            createText(
                statusText[state.status],
                statusColor[state.status]
            ),
            createText(
                `Provedor: ${state.provider}`,
                "#b3b3b3"
            )
        );

        if (state.error) {
            root.append(
                createText(state.error, "#ff6464")
            );
        }

        if (state.results.length > 0) {
            root.append(
                createText(
                    `Versões encontradas: ${state.results.length}`,
                    "#b3b3b3"
                )
            );

            const automatic = createButton(
                savedId === undefined
                    ? "✓ Seleção automática"
                    : "Seleção automática",
                () => actions.select(null)
            );

            if (savedId === undefined) {
                automatic.style.borderColor = "#ff6262";
            }

            root.append(automatic);

            const list = document.createElement("div");

            Object.assign(list.style, {
                display: "flex",
                flexDirection: "column",
                gap: "6px",
                maxHeight: "190px",
                overflowY: "auto",
                paddingRight: "4px"
            });

            const sorted = [...state.results].sort(
                (a, b) =>
                    Math.abs(a.duration - (track?.duration || 0)) -
                    Math.abs(b.duration - (track?.duration || 0))
            );

            for (const result of sorted) {
                const selected =
                    result.id === state.selectedId;

                const button = createButton(
                    "",
                    () => actions.select(result.id)
                );

                const name = createText(
                    `${selected ? "✓ " : ""}${result.albumName || result.trackName}`
                );

                const details = createText(
                    `${result.artistName} · ${formatDuration(result.duration)}`,
                    "#b3b3b3",
                    "11px"
                );

                const difference = Math.abs(
                    result.duration - (track?.duration || 0)
                );

                const durationInfo = createText(
                    `Diferença: ${difference.toFixed(1)} s`,
                    difference > 8
                        ? "#e5b849"
                        : "#b3b3b3",
                    "11px"
                );

                if (selected) {
                    button.style.borderColor = "#ff6262";
                }

                button.append(
                    name,
                    details,
                    durationInfo
                );

                list.appendChild(button);
            }

            root.appendChild(list);
        }

        const refreshButton = createButton(
            "Buscar novamente",
            actions.refresh
        );

        refreshButton.disabled =
            state.status === "loading";

        refreshButton.style.textAlign = "center";

        root.append(
            refreshButton,
            createText(
                "Seleção salva por videoclipe",
                "#888888",
                "11px"
            )
        );
    }

    root.addEventListener(
        "lyrics-panel-refresh",
        render
    );

    render();

    return root;
}

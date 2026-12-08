
import { settings, updateSettings } from "./settings";
import { applyStyles } from "./overlay";
import type { Settings } from "./types";

export function createAppearancePanel(): HTMLDivElement {
    const root = document.createElement("div");

    Object.assign(root.style, {
        display: "flex",
        flexDirection: "column",
        gap: "14px"
    });

    function update(values: Partial<Settings>): void {
        updateSettings(values);
        applyStyles();
    }

    function createSlider(
        title: string,
        min: number,
        max: number,
        step: number,
        value: number,
        suffix: string,
        onChange: (value: number) => void
    ): HTMLDivElement {
        const wrapper = document.createElement("div");

        Object.assign(wrapper.style, {
            display: "flex",
            flexDirection: "column",
            gap: "8px"
        });

        const header = document.createElement("div");

        Object.assign(header.style, {
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: "12px",
            color: "#b3b3b3"
        });

        const label = document.createElement("span");
        label.textContent = title;

        const valueLabel = document.createElement("span");
        valueLabel.textContent = `${value}${suffix}`;
        valueLabel.style.color = "#ffffff";

        const input = document.createElement("input");

        input.type = "range";
        input.min = String(min);
        input.max = String(max);
        input.step = String(step);
        input.value = String(value);

        input.setAttribute("aria-label", title);

        Object.assign(input.style, {
            width: "100%",
            accentColor: "#ff6262",
            cursor: "pointer"
        });

        input.addEventListener("input", () => {
            const next = Number(input.value);

            valueLabel.textContent = `${next}${suffix}`;

            onChange(next);
        });

        header.append(label, valueLabel);
        wrapper.append(header, input);

        return wrapper;
    }

    function render(): void {
        root.replaceChildren();

        const fontSize = createSlider(
            "Tamanho da fonte",
            16,
            64,
            1,
            settings.fontSize,
            "px",
            value => update({ fontSize: value })
        );

        const backgroundOpacity = createSlider(
            "Opacidade do fundo",
            0,
            100,
            5,
            Math.round(settings.backgroundOpacity * 100),
            "%",
            value => update({
                backgroundOpacity: value / 100
            })
        );

        const bottomPosition = createSlider(
            "Posição vertical",
            0,
            40,
            1,
            settings.bottomPosition,
            "%",
            value => update({
                bottomPosition: value
            })
        );

        const colorWrapper = document.createElement("div");

        Object.assign(colorWrapper.style, {
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center"
        });

        const colorLabel = document.createElement("span");

        colorLabel.textContent = "Cor da legenda";
        colorLabel.style.fontSize = "12px";
        colorLabel.style.color = "#b3b3b3";

        const colorInput = document.createElement("input");

        colorInput.type = "color";
        colorInput.value = settings.color;

        colorInput.setAttribute(
            "aria-label",
            "Cor da legenda"
        );

        Object.assign(colorInput.style, {
            width: "42px",
            height: "28px",
            background: "transparent",
            border: "none",
            cursor: "pointer"
        });

        colorInput.addEventListener("input", () => {
            update({
                color: colorInput.value
            });
        });

        colorWrapper.append(colorLabel, colorInput);

        const resetButton = document.createElement("button");

        resetButton.type = "button";
        resetButton.textContent = "Restaurar aparência";

        Object.assign(resetButton.style, {
            background: "#282828",
            color: "#ffffff",
            border: "1px solid #444444",
            borderRadius: "6px",
            padding: "10px",
            fontSize: "12px",
            cursor: "pointer"
        });

        resetButton.addEventListener("click", () => {
            update({
                fontSize: 30,
                color: "#ffffff",
                backgroundOpacity: 0.65,
                bottomPosition: 8
            });

            render();
        });

        root.append(
            fontSize,
            backgroundOpacity,
            bottomPosition,
            colorWrapper,
            resetButton
        );
    }

    render();

    return root;
}

declare const chrome: {
    runtime: {
        id?: string;
        sendMessage(message: unknown): Promise<unknown>;
        onMessage: {
            addListener(listener: (
                message: unknown,
                sender: { id?: string; url?: string; tab?: { id?: number } },
                respond: (response: unknown) => void
            ) => boolean | void): void;
        };
    };
    storage: {
        local: {
            get(keys: string[]): Promise<Record<string, unknown>>;
            set(values: Record<string, unknown>): Promise<void>;
        };
    };
};

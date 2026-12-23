import { Command } from 'obsidian';

declare module 'obsidian' {
    interface App {
        plugins?: {
            manifests: Record<string, { name: string }>;
        };
        commands: {
            commands: Record<string, Command>;
            listCommands(): Command[];
            findCommand(id: string): Command | undefined;
        }
    }
}

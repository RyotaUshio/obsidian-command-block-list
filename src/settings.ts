import { Command, PluginSettingTab, Setting } from 'obsidian';

import type CommandBlockListPlugin from 'main';


export interface CommandBlockListSettings {
	blockList: string[];
}

export const DEFAULT_SETTINGS: CommandBlockListSettings = {
	blockList: []
};

interface CommandGroup {
	name: string;
	commands: Command[];
	expanded: boolean;
}

export class CommandBlockListSettingTab extends PluginSettingTab {
	constructor(public plugin: CommandBlockListPlugin) {
		super(plugin.app, plugin);
	}

	private getGroups(): CommandGroup[] {
		// listCommands() is filtered by this plugin. Use the full registry so
		// previously blocked commands can always be made visible again.
		const groups = new Map<string, CommandGroup>();
		const manifests = this.app.plugins?.manifests;
		for (const command of Object.values(this.app.commands.commands)) {
			const prefix = command.id.split(':', 1)[0];
			const plugin = manifests?.[prefix];
			const key = plugin ? prefix : '';
			let group = groups.get(key);
			if (!group) {
				group = { name: plugin?.name ?? 'Obsidian and other commands', commands: [], expanded: false };
				groups.set(key, group);
			}
			group.commands.push(command);
		}
		for (const group of groups.values()) {
			group.commands.sort((a, b) => a.name.localeCompare(b.name));
		}
		return Array.from(groups.values()).sort((a, b) => a.name.localeCompare(b.name));
	}

	display(): void {
		this.containerEl.empty();
		const groups = this.getGroups();
		const { blockList } = this.plugin.settings;
		const blocked = new Set(blockList.filter(Boolean));
		let query = '';
		let hiddenOnly = false;

		new Setting(this.containerEl)
			.setName('Command visibility')
			.setDesc('Uncheck commands to hide them from the command palette. Group actions only affect matching commands.')
			.addSearch(search => search.setPlaceholder('Search plugins or commands').onChange(value => {
				query = value.trim().toLowerCase();
				render();
			}));
		new Setting(this.containerEl)
			.setName('Show only hidden commands')
			.addToggle(toggle => toggle.setValue(hiddenOnly).onChange(value => {
				hiddenOnly = value;
				render();
			}));
		const list = this.containerEl.createDiv();

		function setVisible(commands: Command[], visible: boolean) {
			for (const { id } of commands) {
				if (visible) blocked.delete(id);
				else blocked.add(id);
			}
			// listCommands holds this array by reference. Preserve blocked IDs
			// from temporarily disabled plugins when updating the selection.
			blockList.splice(0, blockList.length, ...blocked);
			if (hiddenOnly) render();
		}

		function render() {
			list.empty();
			for (const group of groups) {
				const matchesPlugin = group.name.toLowerCase().includes(query);
				const matches = group.commands.filter(command =>
					(!hiddenOnly || blocked.has(command.id)) &&
					(matchesPlugin || command.name.toLowerCase().includes(query) || command.id.toLowerCase().includes(query))
				);
				if (!matches.length) continue;

				const details = list.createEl('details');
				const summary = details.createEl('summary');
				const updateCount = () => {
					const visible = group.commands.filter(command => !blocked.has(command.id)).length;
					summary.setText(`${group.name} · ${visible}/${group.commands.length} visible`);
				};
				updateCount();

				// Only build checkboxes for groups the user opens. Searching
				// temporarily expands matches without changing the normal view.
				const filtering = !!query || hiddenOnly;
				details.addEventListener('toggle', () => {
					if (!filtering) group.expanded = details.open;
					if (!details.open || details.childElementCount > 1) return;
					renderCommands(details.createDiv(), matches, matches.length !== group.commands.length, hiddenOnly,
						blocked, (commands, visible) => {
							setVisible(commands, visible);
							updateCount();
						});
				});
				details.open = filtering || group.expanded;
			}
			if (!list.childElementCount) list.createEl('p', { text: 'No matching commands.' });
		}
		render();
	}

	hide() {
		this.plugin.saveSettings();
	}
}

function renderCommands(
	container: HTMLElement, commands: Command[], filtered: boolean, hiddenOnly: boolean,
	blocked: Set<string>, setVisible: (commands: Command[], visible: boolean) => void
) {
	const inputs: HTMLInputElement[] = [];
	function setAll(visible: boolean) {
		for (const input of inputs) input.checked = visible;
		setVisible(commands, visible);
	}

	const actions = new Setting(container)
		.addButton(button => button.setButtonText(filtered ? 'Show matching' : 'Show all')
			.onClick(() => setAll(true)));
	if (!hiddenOnly) {
		actions.addButton(button => button.setButtonText(filtered ? 'Hide matching' : 'Hide all')
			.onClick(() => setAll(false)));
	}
	for (const command of commands) {
		const label = container.createDiv().createEl('label', { attr: { title: command.id } });
		const input = label.createEl('input', { type: 'checkbox' });
		input.checked = !blocked.has(command.id);
		input.addEventListener('change', () => setVisible([command], input.checked));
		label.appendText(' ' + command.name);
		inputs.push(input);
	}
}

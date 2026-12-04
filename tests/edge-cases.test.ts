import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from 'obsidian-test-mocks/obsidian';
import FountainReferencePanelPlugin, { fileStamp } from '../src/main';
import manifest from '../manifest.json';
import { resetPro } from '../src/pro';
import { cleanLine, inFolders, parseFolders, parseFountain, sceneHeading } from '../src/scan';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';

afterEach(() => {
	resetPro();
	vi.restoreAllMocks();
});

describe('edge-case hardening', () => {
	it('handles UTF-8 BOM and CRLF line endings in Fountain scripts', () => {
		const bomScript = '\uFEFFINT. HARBOR - DAY\r\n\r\n[[>Ada|Captain]] enters.\r\n';
		const refs = parseFountain(bomScript);
		expect(refs).toHaveLength(1);
		expect(refs[0]).toMatchObject({
			linkpath: 'Ada',
			display: 'Captain',
			scene: 'INT. HARBOR - DAY',
			line: 3,
		});

		const bomBoneyard = '\uFEFF/* [[>Hidden]] */\r\n\r\nINT. DOCK - NIGHT\r\n\r\n[[>Ben]] waits.';
		const refs2 = parseFountain(bomBoneyard);
		expect(refs2.map((r) => [r.linkpath, r.scene, r.line])).toEqual([['Ben', 'INT. DOCK - NIGHT', 5]]);
	});

	it('handles empty or malformed inputs safely', () => {
		expect(parseFountain('')).toEqual([]);
		expect(parseFountain(null as unknown as string)).toEqual([]);
		expect(cleanLine('')).toBe('');
		expect(cleanLine(undefined as unknown as string)).toBe('');
		expect(sceneHeading(null as unknown as string)).toBeNull();
		expect(parseFolders(null as unknown as string)).toEqual([]);
		expect(normalizeSettings('corrupt' as never)).toEqual(DEFAULT_SETTINGS);
	});

	it('normalizes Windows backslash paths in parseFolders and inFolders', () => {
		expect(parseFolders('Scripts\\Feature film\n\\Drafts\\Act 1\\, Scripts\\Feature film')).toEqual([
			'Scripts/Feature film',
			'Drafts/Act 1',
		]);
		expect(inFolders('Scripts\\Feature film\\pilot.fountain', ['Scripts\\Feature film'])).toBe(true);
		expect(inFolders('Scripts/Feature film/pilot.fountain', ['\\Scripts\\Feature film\\'])).toBe(true);
		expect(inFolders('Other/pilot.fountain', ['Scripts\\Feature film'])).toBe(false);
		expect(inFolders('Any/pilot.fountain', [])).toBe(true);
	});

	it('guards invalid Date values in fileStamp', () => {
		const stamp = fileStamp(new Date(Number.NaN));
		expect(stamp).not.toContain('NaN');
		expect(stamp).toMatch(/^\d{4}-\d{2}-\d{2} \d{4}$/);
	});

	it('guards onload and clears pro state on onunload', async () => {
		const app = App.createConfigured__({ files: { 'Ada.md': '# Ada' } });
		const plugin = new FountainReferencePanelPlugin(app as never, manifest as never);
		plugin.manifest = manifest as never;
		await plugin.onload();
		expect(plugin.pro).not.toBeNull();
		plugin.onunload();
		expect(plugin.pro).toBeNull();

		let resolveLoad!: (v: unknown) => void;
		const app2 = App.createConfigured__({ files: { 'Ada.md': '# Ada' } });
		const plugin2 = new FountainReferencePanelPlugin(app2 as never, manifest as never);
		plugin2.manifest = manifest as never;
		vi.spyOn(plugin2, 'loadData').mockImplementation(() => new Promise((r) => { resolveLoad = r; }));
		const pendingLoad = plugin2.onload();
		plugin2.onunload();
		resolveLoad({});
		await pendingLoad;
		expect(plugin2.pro).toBeNull();
	});
});

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Frontend Custom Hooks TSDoc Documentation', () => {
  const hooksDir = path.resolve(__dirname, '../hooks');
  const mobileHooksDir = path.resolve(__dirname, '../mobile/hooks');

  it('validates comprehensive TSDoc in useClipboard.ts', () => {
    const filePath = path.join(hooksDir, 'useClipboard.ts');
    const content = fs.readFileSync(filePath, 'utf-8');

    expect(content).toContain('UseClipboardOptions');
    expect(content).toContain('UseClipboardResult');
    expect(content).toContain('@param');
    expect(content).toContain('@returns');
    expect(content).toContain('@example');
    expect(content).toContain('resetTimeout');
  });

  it('validates comprehensive TSDoc in useDebounce.ts', () => {
    const filePath = path.join(hooksDir, 'useDebounce.ts');
    const content = fs.readFileSync(filePath, 'utf-8');

    expect(content).toContain('@template T');
    expect(content).toContain('@param');
    expect(content).toContain('@returns');
    expect(content).toContain('@example');
  });

  it('validates comprehensive TSDoc in useLiveViewers.ts', () => {
    const filePath = path.join(hooksDir, 'useLiveViewers.ts');
    const content = fs.readFileSync(filePath, 'utf-8');

    expect(content).toContain('@fileoverview');
    expect(content).toContain('LiveStats');
    expect(content).toContain('@returns {LiveStats}');
    expect(content).toContain('@example');
    expect(content).toContain('@internal');
  });

  it('validates comprehensive TSDoc in useMobileDetect.ts', () => {
    const filePath = path.join(mobileHooksDir, 'useMobileDetect.ts');
    const content = fs.readFileSync(filePath, 'utf-8');

    expect(content).toContain('@fileoverview');
    expect(content).toContain('useMobileDetect');
    expect(content).toContain('useScreenSize');
    expect(content).toContain('useDarkMode');
    expect(content).toContain('@param {number}');
    expect(content).toContain('@returns');
    expect(content).toContain('@example');
  });
});

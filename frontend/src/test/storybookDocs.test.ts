import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Storybook Design System Stories Documentation', () => {
  const storiesDir = path.resolve(__dirname, '../stories');

  const coreDesignSystemStories = [
    'Button.stories.tsx',
    'Badge.stories.tsx',
    'Card.stories.tsx',
    'ToolDropZone.stories.tsx',
    'ToolSpecsCard.stories.tsx',
    'ToolWorkflowSteps.stories.tsx',
  ];

  it('verifies comprehensive Storybook coverage (>= 50 component story files)', () => {
    const allStoryFiles = fs
      .readdirSync(storiesDir)
      .filter((file) => file.endsWith('.stories.tsx'));

    expect(allStoryFiles.length).toBeGreaterThanOrEqual(50);

    coreDesignSystemStories.forEach((file) => {
      expect(allStoryFiles, `Core story file ${file} should exist`).toContain(file);
    });
  });

  it('validates autodocs tags and Component Story Format metadata across ALL story files', () => {
    const allStoryFiles = fs
      .readdirSync(storiesDir)
      .filter((file) => file.endsWith('.stories.tsx'));

    allStoryFiles.forEach((file) => {
      const content = fs.readFileSync(path.join(storiesDir, file), 'utf-8');
      expect(content, `${file} missing autodocs tag`).toContain("tags: ['autodocs']");
      expect(content, `${file} missing title`).toContain('title:');
      expect(content, `${file} missing component`).toContain('component:');
      expect(content, `${file} missing default meta export`).toContain('export default meta');
    });
  });

  it('verifies comprehensive argTypes documentation in Button and Badge stories', () => {
    const buttonStory = fs.readFileSync(path.join(storiesDir, 'Button.stories.tsx'), 'utf-8');
    expect(buttonStory).toContain('argTypes:');
    expect(buttonStory).toContain('variant:');
    expect(buttonStory).toContain('size:');
    expect(buttonStory).toContain('loading:');
    expect(buttonStory).toContain('Primary: Story');
    expect(buttonStory).toContain('LoadingState: Story');

    const badgeStory = fs.readFileSync(path.join(storiesDir, 'Badge.stories.tsx'), 'utf-8');
    expect(badgeStory).toContain('argTypes:');
    expect(badgeStory).toContain('variant:');
    expect(badgeStory).toContain('size:');
    expect(badgeStory).toContain('ProPlan: Story');
    expect(badgeStory).toContain('StudentDiscount: Story');
  });

  it('verifies design system markdown documentation guide exists', () => {
    const docPath = path.resolve(__dirname, '../../../docs/DESIGN_SYSTEM_STORYBOOK.md');
    expect(fs.existsSync(docPath)).toBe(true);

    const docContent = fs.readFileSync(docPath, 'utf-8');
    expect(docContent).toContain('ConvertXAI — Design System & Storybook Documentation');
    expect(docContent).toContain('Button');
    expect(docContent).toContain('Badge');
    expect(docContent).toContain('ToolDropZone');
    expect(docContent).toContain('WCAG 2.1 AA');
    expect(docContent).toContain('Chromatic');
    expect(docContent).toContain('Percy');
  });
});

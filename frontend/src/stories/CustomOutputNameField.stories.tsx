import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { CustomOutputNameField } from '../tools/common/CustomOutputNameField';

const meta: Meta<typeof CustomOutputNameField> = {
  title: 'Tools/Common/CustomOutputNameField',
  component: CustomOutputNameField,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Auto-sanitizing custom filename input stripping OS-reserved characters and preserving target extension.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof CustomOutputNameField>;

export const Interactive: Story = {
  render: () => {
    const [val, setVal] = useState('quarterly_report_2026');
    return (
      <div className="w-[420px]">
        <CustomOutputNameField
          value={val}
          onChange={setVal}
          extension="pdf"
          defaultName="merged_output"
          onResetDefault={() => setVal('merged_output')}
        />
      </div>
    );
  },
};

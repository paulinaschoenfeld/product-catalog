import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { BooleanValueEditor } from './BooleanValueEditor';

it('distinguishes unset, false and true with keyboard-accessible controls', () => {
    const Field = () => {
        const [value, onChange] = useState('');
        return (
            <>
                <label id="boolean-label">Flag</label>
                <BooleanValueEditor
                    value={value}
                    onChange={onChange}
                    onBlur={() => undefined}
                    inputRef={() => undefined}
                    id="boolean"
                    labelId="boolean-label"
                    disabled={false}
                />
                <output>{JSON.stringify(value)}</output>
            </>
        );
    };
    render(<Field />);
    expect(screen.getByText('Not set')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Set No' }));
    expect(screen.getByText('"false"')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: 'Flag' }));
    expect(screen.getByText('"true"')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear value' }));
    expect(screen.getByText('Not set')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: 'Flag' }));
    expect(screen.getByText('"true"')).toBeInTheDocument();
});

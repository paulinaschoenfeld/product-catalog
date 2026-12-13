import { Box, LinearProgress, Typography } from '@mui/material';

const completeness = (populated: number, required: number) => {
    return {
        label: `${populated}/${required}`,
        percent: required === 0 ? 100 : Math.min(100, (populated / required) * 100),
    };
};

export const Completeness = ({
    populated,
    required,
    expanded = false,
}: {
    populated: number;
    required: number;
    expanded?: boolean;
}) => {
    const result = completeness(populated, required);
    return (
        <Box sx={{ width: expanded ? '100%' : 108, py: 1 }}>
            <Typography
                variant="body2"
                sx={{ fontVariantNumeric: 'tabular-nums', mb: 0.5 }}
            >
                {result.label}
                {expanded ? ` required attributes populated (${Math.round(result.percent)}%)` : ''}
            </Typography>
            <LinearProgress
                variant="determinate"
                value={result.percent}
                aria-label={`Completeness ${result.label}`}
                color={result.percent === 100 ? 'success' : 'primary'}
                sx={{ height: 4, borderRadius: 2 }}
            />
        </Box>
    );
};

import { useEffect, useRef } from 'react';

export const stickyMedia = '@media (min-width: 1200px) and (min-height: 600px)';
export const useStickyHeight = (property: string) => {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const node = ref.current;
        if (!node) return;
        const update = () =>
            node.parentElement?.style.setProperty(
                property,
                `${node.getBoundingClientRect().height}px`,
            );
        update();
        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(update);
        observer.observe(node);
        return () => observer.disconnect();
    }, [property]);
    return ref;
};

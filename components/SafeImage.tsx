"use client";

import React from "react";
import { cn } from "@/lib/utils";

type SafeImageProps = React.ImgHTMLAttributes<HTMLImageElement> & {
    src: string;
    fallbackSrc?: string;
    fill?: boolean;
    priority?: boolean;
};

export default function SafeImage({
    fallbackSrc = "/images/veg-tomato.jpg",
    src,
    onError,
    fill,
    priority,
    className,
    style,
    loading,
    ...props
}: SafeImageProps) {
    const [resolvedSrc, setResolvedSrc] = React.useState(src);

    React.useEffect(() => {
        setResolvedSrc(src);
    }, [src]);

    return (
        <img
            {...props}
            src={resolvedSrc}
            loading={priority ? "eager" : loading ?? "lazy"}
            decoding="async"
            className={cn(fill && "absolute inset-0 h-full w-full", className)}
            style={style}
            onError={(event) => {
                if (resolvedSrc !== fallbackSrc) {
                    setResolvedSrc(fallbackSrc);
                }
                onError?.(event);
            }}
        />
    );
}

"use client";

import Image from "next/image";
import { useState } from "react";
import { safeMedia } from "./catalog";
import { Icon } from "./shell";

export function Photo({ url, alt, eager = false }: { url: string | null; alt: string; eager?: boolean }) {
  const src = safeMedia(url);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!src || failedSrc === src) return <span className="placeholder"><Icon name="temple"/>{alt && "Ảnh chưa sẵn sàng"}</span>;
  return <Image loading={eager ? "eager" : "lazy"} unoptimized src={src} width={960} height={600} alt={alt} onError={() => setFailedSrc(src)}/>;
}

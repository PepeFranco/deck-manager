import { useState } from "react";
import { imageUrl } from "../lib/paths";

export default function CardThumb({ cardId, name }) {
  const [imgError, setImgError] = useState(false);
  if (!cardId || imgError) {
    return (
      <div className="w-9 h-[52px] shrink-0 rounded bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-300 text-[8px] text-center leading-tight p-0.5">
        {name}
      </div>
    );
  }
  return (
    <img
      src={imageUrl(cardId)}
      alt={name}
      onError={() => setImgError(true)}
      className="w-9 h-[52px] shrink-0 rounded object-cover border border-gray-200"
    />
  );
}

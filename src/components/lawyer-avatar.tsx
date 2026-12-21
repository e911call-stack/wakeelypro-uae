"use client";

import Image from "next/image";

type LawyerWithUser = {
  avatarUrl: string | null;
  user: { name: string };
};

export function LawyerAvatar({ lawyer, size = 40 }: { lawyer: LawyerWithUser; size?: number }) {
  if (lawyer.avatarUrl) {
    return (
      <Image
        src={lawyer.avatarUrl}
        alt={lawyer.user.name}
        width={size}
        height={size}
        className="rounded-full object-cover"
      />
    );
  }
  const initials = lawyer.user.name
    ?.split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("");
  return (
    <div
      style={{ width: size, height: size }}
      className="grid place-items-center rounded-full bg-gradient-to-br from-brand-600 to-brand-400 text-sm font-bold text-white"
    >
      {initials ?? "?"}
    </div>
  );
}

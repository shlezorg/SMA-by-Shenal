"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";

/**
 * The hidden form PayHere's checkout expects. It submits itself as soon as the
 * page opens; the visible button is the fallback if scripts are blocked.
 */
export function PayHereForm({ action, fields, label }: { action: string; fields: Record<string, string>; label: string }) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    ref.current?.submit();
  }, []);
  return (
    <form ref={ref} method="post" action={action} className="flex flex-col items-start gap-3">
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <Button type="submit">{label}</Button>
    </form>
  );
}

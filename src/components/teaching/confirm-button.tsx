"use client";

import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";

/** A submit button that asks the browser to confirm before a destructive change. */
export function ConfirmButton({ message, ...props }: ComponentProps<typeof Button> & { message: string }) {
  return (
    <Button
      type="submit"
      {...props}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    />
  );
}

"use client";

import { Check, ChevronDown } from "lucide-react";
import { cn } from "cn";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface SelectDropdownOption<T extends string = string> {
  value: T;
  label: string;
}

export function SelectDropdown<T extends string = string>({
  id,
  ariaLabel,
  value,
  options,
  onChange,
  disabled = false,
  align = "start",
  className,
  contentClassName,
  placeholder = "Select...",
}: {
  id?: string;
  ariaLabel?: string;
  value: T;
  options: ReadonlyArray<SelectDropdownOption<T>>;
  onChange: (value: T) => void;
  disabled?: boolean;
  align?: "start" | "center" | "end";
  className?: string;
  contentClassName?: string;
  placeholder?: string;
}) {
  const selected = options.find((opt) => opt.value === value);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          className={cn(
            "inline-flex min-h-[38px] items-center justify-between gap-2 rounded-[10px] border border-[#E5E7EB] bg-white px-3 py-1.5 text-left text-[13px] font-medium text-[#111111] transition-colors hover:bg-[#F9FAFB] focus-visible:border-[#2B2644] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
            className
          )}
        >
          <span className="truncate">{selected?.label ?? placeholder}</span>
          <ChevronDown
            size={14}
            strokeWidth={1.75}
            aria-hidden="true"
            className="shrink-0 text-[#667085]"
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        className={cn(
          "min-w-[max(11rem,var(--radix-dropdown-menu-trigger-width))]",
          contentClassName
        )}
      >
        {options.map((opt) => {
          const isSelected = opt.value === value;
          return (
            <DropdownMenuItem
              key={opt.value}
              onSelect={() => {
                if (opt.value !== value) {
                  onChange(opt.value);
                }
              }}
              className={cn(
                "justify-between gap-3",
                isSelected && "bg-[#ECEAF2]/70 text-[#2B2644]"
              )}
            >
              <span className="truncate">{opt.label}</span>
              {isSelected ? (
                <Check
                  size={14}
                  strokeWidth={2}
                  className="shrink-0 text-[#2B2644]!"
                  aria-hidden="true"
                />
              ) : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

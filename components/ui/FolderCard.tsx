"use client";

import { cn } from "cn";
import {
  FolderOpen,
  MoreHorizontal,
  Pencil,
  Share2,
  Trash2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDateShort } from "@/lib/utils/format";

export interface FolderItem {
  id: string;
  name: string;
  documentCount: number;
  updatedAt?: string | null;
}

interface FolderCardProps {
  folder: FolderItem;
  onOpen?: (folder: FolderItem) => void;
  onRename?: (folder: FolderItem) => void;
  onShare?: (folder: FolderItem) => void;
  onDelete?: (folder: FolderItem) => void;
  className?: string;
}

/**
 * Folder card component adapted to the TrustVault design system
 * (accessible local implementation substituting swamimalode07/rare-ui/folder-component).
 */
export function FolderCard({
  folder,
  onOpen,
  onRename,
  onShare,
  onDelete,
  className,
}: FolderCardProps) {
  const hasMenu = Boolean(onOpen || onRename || onShare || onDelete);

  return (
    <div
      className={cn(
        "group relative flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 transition-all duration-150 hover:border-[#2B2644]/30 hover:shadow-[0_4px_16px_-4px_rgba(43,38,68,0.08)]",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => onOpen?.(folder)}
          disabled={!onOpen}
          className="flex min-w-0 flex-1 items-start gap-3 text-left focus-visible:outline-none"
        >
          {/* Layered folder icon motif */}
          <div className="relative flex h-11 w-12 shrink-0 items-end justify-center pt-1.5">
            <div className="absolute left-0 top-0 h-2.5 w-5 rounded-t-md border border-b-0 border-[#DDD6FE] bg-[#ECEAF2]" />
            <div className="relative flex h-9 w-12 items-center justify-center rounded-lg rounded-tl-none border border-[#DDD6FE] bg-[#ECEAF2] text-[#2B2644] transition-transform duration-150 group-hover:-translate-y-0.5">
              <FolderOpen size={18} strokeWidth={1.75} aria-hidden="true" />
            </div>
          </div>

          <div className="min-w-0 flex-1 pt-0.5">
            <div
              className="truncate text-[14px] font-semibold text-[#111111]"
              title={folder.name}
            >
              {folder.name}
            </div>
            <div className="tabular-nums mt-0.5 text-[12px] text-[#667085]">
              {folder.documentCount}{" "}
              {folder.documentCount === 1 ? "document" : "documents"}
            </div>
          </div>
        </button>

        {hasMenu && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`Folder actions for ${folder.name}`}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#667085] transition hover:bg-[#F5F5F5] hover:text-[#111111]"
              >
                <MoreHorizontal size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {onOpen && (
                <DropdownMenuItem onClick={() => onOpen(folder)}>
                  <FolderOpen size={14} strokeWidth={1.75} />
                  <span>Open</span>
                </DropdownMenuItem>
              )}
              {onRename && (
                <DropdownMenuItem onClick={() => onRename(folder)}>
                  <Pencil size={14} strokeWidth={1.75} />
                  <span>Rename</span>
                </DropdownMenuItem>
              )}
              {onShare && (
                <DropdownMenuItem onClick={() => onShare(folder)}>
                  <Share2 size={14} strokeWidth={1.75} />
                  <span>Share</span>
                </DropdownMenuItem>
              )}
              {onDelete && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => onDelete(folder)}
                  >
                    <Trash2 size={14} strokeWidth={1.75} />
                    <span>Delete</span>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {folder.updatedAt && (
        <div className="mt-3 border-t border-[#F3F4F6] pt-2.5 text-[11px] text-[#98A2B3]">
          Modified {formatDateShort(folder.updatedAt)}
        </div>
      )}
    </div>
  );
}

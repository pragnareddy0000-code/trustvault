"use client";

import { cn } from "cn";
import {
  Folder,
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
import { formatDateDayMonthYear } from "@/lib/utils/format";

export interface FolderItem {
  id: string;
  parentId?: string | null;
  name: string;
  documentCount: number;
  createdAt?: string | null;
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
 * Folder card component adapted to the TrustVault design system.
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
  const displayDate = folder.updatedAt ?? folder.createdAt;

  return (
    <div
      className={cn(
        "group relative flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 transition-all duration-150 hover:border-[#2B2644]/30 hover:shadow-[0_4px_16px_-4px_rgba(43,38,68,0.08)]",
        className
      )}
    >
      <div className="flex items-start justify-between gap-2">
        {/* Layered folder icon motif */}
        <div className="relative flex h-10 w-12 shrink-0 items-end justify-center pt-1.5">
          <div className="absolute top-0 left-0 h-2.5 w-5 rounded-t-md bg-[#ECEAF2]" />
          <div className="relative flex h-8.5 w-12 items-center justify-center rounded-lg rounded-tl-none bg-[#ECEAF2] text-[#4E466E] transition-transform duration-150 group-hover:-translate-y-0.5">
            <Folder size={18} strokeWidth={1.75} aria-hidden="true" />
          </div>
        </div>

        {hasMenu && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`Folder actions for ${folder.name}`}
                className="relative z-10 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#667085] transition hover:bg-[#F5F5F5] hover:text-[#111111]"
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

      <button
        type="button"
        onClick={() => onOpen?.(folder)}
        disabled={!onOpen}
        aria-label={`Open folder ${folder.name}`}
        className="mt-3.5 block w-full cursor-pointer text-left after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none disabled:cursor-default"
      >
        <div
          className="truncate text-[14px] font-semibold text-[#111111] transition-colors group-hover:text-[#2B2644]"
          title={folder.name}
        >
          {folder.name}
        </div>
        <div className="tabular-nums mt-1 text-[12px] text-[#667085]">
          {folder.documentCount}{" "}
          {folder.documentCount === 1 ? "file" : "files"}
          {displayDate ? ` · ${formatDateDayMonthYear(displayDate)}` : ""}
        </div>
      </button>
    </div>
  );
}

export function FolderTable({
  folders,
  onOpen,
  onRename,
  onShare,
  onDelete,
}: {
  folders: FolderItem[];
  onOpen?: (folder: FolderItem) => void;
  onRename?: (folder: FolderItem) => void;
  onShare?: (folder: FolderItem) => void;
  onDelete?: (folder: FolderItem) => void;
}) {
  const hasMenu = Boolean(onOpen || onRename || onShare || onDelete);

  return (
    <div className="tv-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[540px] text-left text-[13px]">
          <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[12px] font-medium text-[#667085]">
            <tr>
              <th scope="col" className="px-5 py-3">
                Folder Name
              </th>
              <th scope="col" className="px-4 py-3">
                Files
              </th>
              <th scope="col" className="px-4 py-3">
                Modified
              </th>
              <th scope="col" className="px-5 py-3 text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3F4F6]">
            {folders.map((folder) => {
              const displayDate = folder.updatedAt ?? folder.createdAt;
              return (
                <tr
                  key={folder.id}
                  className="transition-colors hover:bg-[#F9FAFB]"
                >
                  <td className="max-w-[280px] px-5 py-3">
                    <button
                      type="button"
                      onClick={() => onOpen?.(folder)}
                      disabled={!onOpen}
                      className="group flex w-full cursor-pointer items-center gap-3 text-left disabled:cursor-default"
                    >
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#ECEAF2] text-[#4E466E]">
                        <Folder size={16} strokeWidth={1.75} aria-hidden="true" />
                      </span>
                      <span
                        className="truncate font-semibold text-[#111111] group-hover:text-[#2B2644] group-hover:underline"
                        title={folder.name}
                      >
                        {folder.name}
                      </span>
                    </button>
                  </td>
                  <td className="tabular-nums whitespace-nowrap px-4 py-3 text-[#667085]">
                    {folder.documentCount}{" "}
                    {folder.documentCount === 1 ? "file" : "files"}
                  </td>
                  <td className="tabular-nums whitespace-nowrap px-4 py-3 text-[#667085]">
                    {displayDate ? formatDateDayMonthYear(displayDate) : "—"}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {onOpen && (
                        <button
                          type="button"
                          onClick={() => onOpen(folder)}
                          className="tv-btn-secondary min-h-[32px] px-3 py-1 text-[12px]"
                        >
                          Open
                        </button>
                      )}
                      {hasMenu && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              aria-label={`Folder actions for ${folder.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#667085] transition hover:bg-[#F3F4F6] hover:text-[#111111]"
                            >
                              <MoreHorizontal
                                size={16}
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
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
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

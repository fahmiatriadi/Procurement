import { useState, useCallback, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { ChevronsUpDown, Check, Globe, Store, X } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL;

async function fetchVendors(search: string): Promise<any[]> {
  try {
    const res: any = await customFetch(
      `${BASE}api/vendors?search=${encodeURIComponent(search)}&limit=50`,
    );
    return res?.data ?? [];
  } catch {
    return [];
  }
}

interface VendorOption {
  id: number;
  vendorCode: string;
  vendorName: string;
  city?: string | null;
  picName?: string | null;
  isGlobal?: boolean;
  vendorType?: string | null;
}

interface VendorComboboxProps {
  value: number | null;
  onChange: (vendorId: number | null, vendor: VendorOption | null) => void;
  placeholder?: string;
  disabled?: boolean;
  initialVendor?: VendorOption | null;
}

export function VendorCombobox({
  value,
  onChange,
  placeholder = "Search or select a vendor…",
  disabled = false,
  initialVendor = null,
}: VendorComboboxProps) {
  const [open, setOpen] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [selectedVendor, setSelectedVendor] = useState<VendorOption | null>(initialVendor);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [debouncedSearch, setDebouncedSearch] = useState("");

  // Sync external value reset (e.g. form reset)
  useEffect(() => {
    if (value === null) {
      setSelectedVendor(null);
      setInputValue("");
    }
  }, [value]);

  // Sync initialVendor when editing an existing document
  useEffect(() => {
    if (initialVendor && !selectedVendor) {
      setSelectedVendor(initialVendor);
    }
  }, [initialVendor]);

  const handleInput = useCallback((val: string) => {
    setInputValue(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setDebouncedSearch(val), 280);
  }, []);

  const { data: vendors = [], isFetching } = useQuery<VendorOption[]>({
    queryKey: ["vendor-search", debouncedSearch],
    queryFn: () => fetchVendors(debouncedSearch),
    staleTime: 30_000,
  });

  const handleSelect = (vendor: VendorOption) => {
    setSelectedVendor(vendor);
    onChange(vendor.id, vendor);
    setOpen(false);
    setInputValue("");
    setDebouncedSearch("");
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedVendor(null);
    onChange(null, null);
    setInputValue("");
    setDebouncedSearch("");
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            "flex h-11 w-full items-center justify-between rounded-xl border-2 border-border bg-white px-4 py-2 text-sm",
            "focus:outline-none focus:border-primary",
            "disabled:opacity-50 disabled:cursor-not-allowed",
            "transition-colors",
            open && "border-primary",
          )}
        >
          {selectedVendor ? (
            <span className="flex items-center gap-2 min-w-0">
              {selectedVendor.isGlobal
                ? <Globe className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                : <Store className="h-3.5 w-3.5 text-muted-foreground shrink-0" />}
              <span className="font-medium truncate">{selectedVendor.vendorName}</span>
              <span className="font-mono text-xs text-muted-foreground shrink-0">{selectedVendor.vendorCode}</span>
            </span>
          ) : (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
          <span className="flex items-center gap-1 ml-2 shrink-0">
            {selectedVendor && !disabled && (
              <span
                role="button"
                tabIndex={0}
                onClick={handleClear}
                onKeyDown={e => e.key === "Enter" && handleClear(e as any)}
                className="rounded-md p-0.5 hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                aria-label="Clear vendor"
              >
                <X className="h-3.5 w-3.5" />
              </span>
            )}
            <ChevronsUpDown className="h-4 w-4 text-muted-foreground" />
          </span>
        </button>
      </PopoverTrigger>

      <PopoverContent
        className="w-[var(--radix-popover-trigger-width)] p-0 shadow-lg border-2 border-border"
        align="start"
        sideOffset={4}
        avoidCollisions
      >
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Type vendor name or code…"
            value={inputValue}
            onValueChange={handleInput}
            className="h-11"
          />
          <CommandList className="max-h-64 overflow-y-auto">
            {isFetching && (
              <div className="px-4 py-3 text-sm text-muted-foreground">Searching…</div>
            )}
            {!isFetching && vendors.length === 0 && (
              <CommandEmpty className="py-6 text-center text-sm text-muted-foreground">
                {debouncedSearch ? "No vendors found." : "Type to search vendors."}
              </CommandEmpty>
            )}
            {!isFetching && vendors.length > 0 && (
              <CommandGroup>
                {vendors.map((vendor) => (
                  <CommandItem
                    key={vendor.id}
                    value={String(vendor.id)}
                    onSelect={() => handleSelect(vendor)}
                    className="flex items-start gap-3 px-3 py-2.5 cursor-pointer"
                  >
                    <Check
                      className={cn(
                        "h-4 w-4 mt-0.5 shrink-0 text-primary",
                        value === vendor.id ? "opacity-100" : "opacity-0",
                      )}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-sm">{vendor.vendorName}</span>
                        {vendor.isGlobal && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-xs bg-blue-100 text-blue-700 font-medium">
                            <Globe className="h-2.5 w-2.5" />Global
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <span className="font-mono text-xs text-primary font-semibold">{vendor.vendorCode}</span>
                        {vendor.city && (
                          <span className="text-xs text-muted-foreground">{vendor.city}</span>
                        )}
                        {vendor.picName && (
                          <span className="text-xs text-muted-foreground">· PIC: {vendor.picName}</span>
                        )}
                        {vendor.vendorType && (
                          <span className="text-xs text-muted-foreground capitalize">· {vendor.vendorType}</span>
                        )}
                      </div>
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

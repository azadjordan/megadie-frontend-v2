import { useEffect, useId, useRef, useState } from "react";
import { FiCheck, FiChevronDown, FiSearch } from "react-icons/fi";
import { useGetUserByIdQuery, useGetUsersAdminQuery } from "../../features/users/usersApiSlice";
import useDebouncedValue from "../../hooks/useDebouncedValue";

const PAGE_SIZE = 25;
const labelStyle = "mb-1 block text-xs font-semibold text-slate-600";

function clientId(client) {
  return String(client?._id || client?.id || "");
}

function clientLabel(client) {
  const name = String(client?.name || "").trim();
  const email = String(client?.email || "").trim();
  return [name, email].filter(Boolean).join(" - ") || clientId(client);
}

function ClientOptions({ id, value, role, approvalStatus, clearLabel, onSelect, selectedLookup, expandInPlace }) {
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const popupRef = useRef(null);
  const openedInView = useRef(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [activeIndex, setActiveIndex] = useState(0);
  const trimmedSearch = search.trim();
  const debouncedSearch = useDebouncedValue(trimmedSearch, 350);
  const settling = trimmedSearch !== debouncedSearch;
  const { currentData, isFetching, isError, refetch } = useGetUsersAdminQuery({
    page,
    limit: PAGE_SIZE,
    role,
    approvalStatus,
    search: debouncedSearch,
    sort: "name",
  }, { skip: settling });

  const loading = settling || isFetching || (!currentData && !isError);
  const clients = loading || isError ? [] : (currentData?.data || currentData?.items || []);
  const active = clients[Math.min(activeIndex, clients.length - 1)];
  const listId = id + "-listbox";
  const activeId = active ? listId + "-" + clientId(active) : undefined;
  const totalPages = currentData?.pagination?.totalPages || currentData?.pages || 1;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!expandInPlace || loading || openedInView.current) return;
    openedInView.current = true;
    popupRef.current?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [expandInPlace, loading]);

  useEffect(() => {
    if (!activeId) return;
    const option = document.getElementById(activeId);
    const list = listRef.current;
    if (!option || !list) return;
    const optionRect = option.getBoundingClientRect();
    const listRect = list.getBoundingClientRect();
    if (optionRect.top < listRect.top) list.scrollTop -= listRect.top - optionRect.top;
    if (optionRect.bottom > listRect.bottom) list.scrollTop += optionRect.bottom - listRect.bottom;
  }, [activeId]);

  function changePage(nextPage) {
    setPage(nextPage);
    setActiveIndex(0);
    inputRef.current?.focus();
  }

  function handleSearchKey(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      if (active) onSelect(active);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (clients.length) {
        const direction = event.key === "ArrowDown" ? 1 : -1;
        setActiveIndex(index => Math.max(0, Math.min(index + direction, clients.length - 1)));
      }
    }
  }

  return (
    <div ref={popupRef} id={id + "-popup"} className={`mt-1 w-full rounded-xl border border-slate-200 bg-white p-2 ${expandInPlace ? "shadow-sm" : "absolute z-40 shadow-xl"}`}>
      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 focus-within:ring-2 focus-within:ring-blue-500/30">
        <FiSearch aria-hidden="true" className="shrink-0 text-slate-400" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Search clients"
          aria-autocomplete="list"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={activeId}
          autoComplete="off"
          placeholder="Search clients..."
          value={search}
          onChange={event => {
            setSearch(event.target.value);
            setPage(1);
            setActiveIndex(0);
          }}
          onKeyDown={handleSearchKey}
          className="min-w-0 flex-1 bg-transparent text-base text-slate-900 outline-none sm:text-sm"
        />
      </div>

      {clearLabel && (
        <button type="button" onClick={() => onSelect(null)} className="mt-1 flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-500">
          {clearLabel}
          {!value && <FiCheck aria-hidden="true" className="shrink-0 text-blue-600" />}
        </button>
      )}
      {selectedLookup.isError && (
        <button type="button" onClick={() => selectedLookup.refetch()} className="w-full rounded-lg px-2 py-2 text-left text-xs text-rose-700 hover:bg-rose-50">
          Retry loading selected client
        </button>
      )}

      <div ref={listRef} id={listId} role="listbox" aria-label="Matching clients" aria-busy={loading} className="max-h-56 overflow-y-auto overscroll-contain">
        {clients.map(client => {
          const optionId = clientId(client);
          const selected = optionId === value;
          return (
            <button
              key={optionId}
              id={listId + "-" + optionId}
              type="button"
              role="option"
              aria-selected={selected}
              tabIndex={-1}
              onMouseDown={event => event.preventDefault()}
              onClick={() => onSelect(client)}
              className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left hover:bg-blue-50 ${active === client ? "bg-blue-50" : ""}`}
            >
              <span className="min-w-0">
                <span className="block break-words text-sm font-medium text-slate-900">{client.name || client.email || optionId}</span>
                {client.email && client.name && <span className="block break-all text-xs text-slate-500">{client.email}</span>}
              </span>
              {selected && <FiCheck aria-hidden="true" className="shrink-0 text-blue-600" />}
            </button>
          );
        })}
      </div>
      {loading && <p role="status" className="px-2 py-3 text-sm text-slate-500">Searching clients...</p>}
      {!loading && isError && (
        <div role="alert" className="px-2 py-3 text-sm text-rose-700">
          Could not load clients. <button type="button" onClick={() => refetch()} className="font-semibold underline">Retry</button>
        </div>
      )}
      {!loading && !isError && clients.length === 0 && <p role="status" className="px-2 py-3 text-sm text-slate-500">No matching clients.</p>}
      {!loading && !isError && (totalPages > 1 || page > 1) && (
        <div className="mt-1 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-600">
          <button type="button" disabled={page === 1} onClick={() => changePage(page - 1)} className="rounded p-1.5 font-semibold hover:bg-slate-100 disabled:opacity-40">Previous</button>
          <span>Page {page} of {totalPages}</span>
          <button type="button" disabled={page >= totalPages} onClick={() => changePage(page + 1)} className="rounded p-1.5 font-semibold hover:bg-slate-100 disabled:opacity-40">Next</button>
        </div>
      )}
    </div>
  );
}

// The caller owns the selected ID and any action that follows selection.
export default function AdminClientPicker({
  id: providedId,
  label,
  labelClassName = labelStyle,
  value = "",
  selectedClient,
  onChange,
  role = "all",
  approvalStatus = "all",
  placeholder = "Select client",
  clearLabel,
  disabled = false,
  invalid = false,
  expandInPlace = false,
}) {
  const generatedId = useId();
  const id = providedId || "client-picker-" + generatedId;
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [remembered, setRemembered] = useState(null);
  const selectedId = String(value || "");
  const knownClient = [selectedClient, remembered].find(client => selectedId && clientId(client) === selectedId);
  const lookup = useGetUserByIdQuery(selectedId, {
    skip: !/^[a-f\d]{24}$/i.test(selectedId) || Boolean(knownClient),
  });
  const resolved = lookup.currentData?.data ?? lookup.currentData;
  const client = knownClient || (clientId(resolved) === selectedId ? resolved : null);
  const visibleLabel = selectedId
    ? clientLabel(client) || (lookup.isFetching ? "Loading client..." : "Client unavailable")
    : placeholder;
  const expanded = open && !disabled;

  useEffect(() => {
    if (!expanded) return;
    const closeOutside = event => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [expanded]);

  function closeAndFocus() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function selectClient(nextClient) {
    const nextId = clientId(nextClient);
    if (nextId !== selectedId) {
      setRemembered(nextClient);
      onChange(nextId, nextClient);
    }
    closeAndFocus();
  }

  return (
    <div
      ref={rootRef}
      className="relative min-w-0"
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (expanded && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          closeAndFocus();
        }
      }}
    >
      <label htmlFor={id} className={labelClassName}>{label}</label>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-expanded={expanded}
        aria-controls={expanded ? id + "-popup" : undefined}
        aria-invalid={invalid || undefined}
        title={clientLabel(client) || selectedId || undefined}
        onClick={() => setOpen(current => !current)}
        onKeyDown={event => {
          if (event.key === "ArrowDown" && !expanded) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-left text-sm text-slate-900 ring-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 ${invalid ? "ring-rose-300" : "ring-slate-200"}`}
      >
        <span className="min-w-0">
          {client?.name && client?.email ? (
            <>
              <span className="block break-words">{client.name}</span>
              <span className="block break-all text-xs text-slate-500">{client.email}</span>
            </>
          ) : (
            <span className="block break-words">{visibleLabel}</span>
          )}
        </span>
        <FiChevronDown aria-hidden="true" className="shrink-0 text-slate-400" />
      </button>
      {expanded && <ClientOptions id={id} value={selectedId} role={role} approvalStatus={approvalStatus} clearLabel={clearLabel} onSelect={selectClient} selectedLookup={lookup} expandInPlace={expandInPlace} />}
    </div>
  );
}

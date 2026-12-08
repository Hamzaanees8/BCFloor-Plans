"use client";

import * as React from "react";
import {
    ColumnDef,
    ColumnFiltersState,
    SortingState,
    VisibilityState,
    flexRender,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
    PaginationState,
} from "@tanstack/react-table";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Pagination } from "./TablePagination";

interface DataTableProps<TData> {
    data: TData[];
    columns: ColumnDef<TData, unknown>[];
    loading?: boolean;
    error?: boolean;
    dataName?: string;
    userType?: string;
    emptyMessage?: string;
    errorMessage?: string;
    initialPagination?: PaginationState;
    pagination?: PaginationState;
    onPaginationChange?: (pagination: PaginationState) => void;
    // White-labeling overrides
    headerBgOverride?: string;
    rowClick?: (data: TData) => void;
    autoResetPageIndex?: boolean;
    manualPagination?: boolean;
    pageCount?: number;
    totalCount?: number;
    onReorder?: (reorderedData: TData[]) => void;
}

export function DataTable<TData>({
    data,
    columns,
    loading = false,
    error = false,
    dataName = "Items",
    userType = "admin",
    emptyMessage = "No Data Available",
    errorMessage = "Failed to load data.",
    initialPagination = { pageIndex: 0, pageSize: 10 },
    pagination: controlledPagination,
    onPaginationChange,
    headerBgOverride,
    rowClick,
    autoResetPageIndex = true,
    manualPagination = false,
    pageCount,
    totalCount,
    onReorder,
}: DataTableProps<TData>) {
    const [sorting, setSorting] = React.useState<SortingState>([]);
    const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
    const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({});
    const [rowSelection, setRowSelection] = React.useState({});
    const [internalPagination, setInternalPagination] = React.useState<PaginationState>(initialPagination);
    const [dragOverIndex, setDragOverIndex] = React.useState<number | null>(null);
    const dragRowIndex = React.useRef<number | null>(null);
    const pagination = controlledPagination !== undefined ? controlledPagination : internalPagination;

    const handleDragStart = (index: number) => {
        dragRowIndex.current = index;
    };

    const handleDragOver = (e: React.DragEvent, index: number) => {
        if (!onReorder) return;
        e.preventDefault();
        setDragOverIndex(index);
    };

    const handleDrop = (dropIndex: number) => {
        if (!onReorder) return;
        const fromIndex = dragRowIndex.current;
        if (fromIndex === null || fromIndex === dropIndex) {
            setDragOverIndex(null);
            dragRowIndex.current = null;
            return;
        }
        const nextData = [...data];
        const [moved] = nextData.splice(fromIndex, 1);
        nextData.splice(dropIndex, 0, moved);
        setDragOverIndex(null);
        dragRowIndex.current = null;
        onReorder(nextData);
    };

    const handleDragEnd = () => {
        setDragOverIndex(null);
        dragRowIndex.current = null;
    };

    const role = (userType as string) || "admin";

    // Default header background logic using white-label CSS variables
    const headerBg = headerBgOverride || `var(--${role}-page-bg, #E4E4E4)`;

    const initialPageIndex = initialPagination.pageIndex;
    const initialPageSize = initialPagination.pageSize;

    React.useEffect(() => {
        if (controlledPagination === undefined) {
            setInternalPagination({ pageIndex: initialPageIndex, pageSize: initialPageSize });
        }
    }, [initialPageIndex, initialPageSize, controlledPagination]);

    const onPaginationChangeRef = React.useRef(onPaginationChange);
    onPaginationChangeRef.current = onPaginationChange;

    // Clamp pagination pageIndex if it exceeds the total pages available for the new data (only client-side)
    React.useEffect(() => {
        if (!manualPagination && !autoResetPageIndex && data.length > 0) {
            const totalPages = Math.ceil(data.length / pagination.pageSize);
            if (pagination.pageIndex >= totalPages) {
                const next = {
                    ...pagination,
                    pageIndex: Math.max(0, totalPages - 1),
                };
                setInternalPagination(next);
                if (onPaginationChangeRef.current) onPaginationChangeRef.current(next);
            }
        }
    }, [data.length, pagination, autoResetPageIndex, manualPagination]);

    const table = useReactTable({
        data,
        columns,
        manualPagination,
        pageCount: manualPagination ? (pageCount ?? -1) : undefined,
        state: {
            sorting,
            columnFilters,
            columnVisibility,
            rowSelection,
            pagination,
        },
        onPaginationChange: (updater) => {
            const nextPagination = typeof updater === "function" ? updater(pagination) : updater;
            if (controlledPagination === undefined) {
                setInternalPagination(nextPagination);
            }
            if (onPaginationChange) onPaginationChange(nextPagination);
        },
        onSortingChange: setSorting,
        onColumnFiltersChange: setColumnFilters,
        getCoreRowModel: getCoreRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        onColumnVisibilityChange: setColumnVisibility,
        onRowSelectionChange: setRowSelection,
        autoResetPageIndex: manualPagination ? false : autoResetPageIndex,
    });

    return (
        <div className="w-full min-w-0 max-w-full">
            <div className="rounded-none border w-full overflow-x-auto custom-scrollbar">
                <Table className="font-alexandria">
                    <TableHeader>
                        {table.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id} className="hover:bg-transparent h-[54px]" style={{ backgroundColor: headerBg }}>
                                {headerGroup.headers.map((header) => (
                                    <TableHead
                                        key={header.id}
                                        className="text-[14px] font-[700] text-[#7D7D7D] pl-[20px] whitespace-nowrap"
                                    >
                                        {header.isPlaceholder
                                            ? null
                                            : flexRender(header.column.columnDef.header, header.getContext())}
                                    </TableHead>
                                ))}
                            </TableRow>
                        ))}
                    </TableHeader>
                    <TableBody className="text-[15px] font-normal">
                        {loading ? (
                            // Skeleton Loading State
                            Array.from({ length: initialPagination.pageSize }).map((_, rowIndex) => (
                                <TableRow key={rowIndex} className="h-[54px] bg-white border-b border-[#E4E4E4]">
                                    {columns.map((_, colIndex) => (
                                        <TableCell key={colIndex} className="pl-[20px] whitespace-nowrap">
                                            <Skeleton className="h-4 w-[80%] bg-gray-200" />
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))
                        ) : table.getRowModel().rows?.length ? (
                            table.getRowModel().rows.map((row) => (
                                <TableRow
                                    key={row.id}
                                    data-state={row.getIsSelected() && "selected"}
                                    draggable={Boolean(onReorder)}
                                    onDragStart={() => onReorder && handleDragStart(row.index)}
                                    onDragOver={(e) => handleDragOver(e, row.index)}
                                    onDrop={() => handleDrop(row.index)}
                                    onDragEnd={handleDragEnd}
                                    className={`h-[50px] transition-colors ${rowClick ? "cursor-pointer" : ""}`}
                                    style={
                                        onReorder && dragOverIndex === row.index && dragRowIndex.current !== row.index
                                            ? { borderTop: "2px solid #4290E9", background: "rgba(66,144,233,0.05)" }
                                            : undefined
                                    }
                                    onClick={() => rowClick?.(row.original)}
                                >
                                    {row.getVisibleCells().map((cell) => (
                                        <TableCell key={cell.id} className="pl-[20px] whitespace-nowrap">
                                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))
                        ) : error ? (
                            <TableRow>
                                <TableCell colSpan={columns.length} className="h-24 text-center text-red-500">
                                    {errorMessage}
                                </TableCell>
                            </TableRow>
                        ) : (
                            <TableRow>
                                <TableCell colSpan={columns.length} className="h-24 text-center">
                                    {emptyMessage}
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>

            <Pagination<TData>
                table={table}
                data={data}
                dataName={dataName}
                userType={userType}
                totalCount={totalCount}
                currentPage={pagination.pageIndex + 1}
            />
        </div>
    );
}

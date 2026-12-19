import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ColumnDef } from '@tanstack/react-table';
import { DataTable } from './DataTable';

type Row = { name: string };
const columns: ColumnDef<Row>[] = [{ id: 'name', header: 'Name', cell: ({ row }) => row.original.name }];
const rows = (count: number, from = 1) => Array.from({ length: count }, (_, index) => ({ name: `Row ${from + index}` }));
const numbers = () => within(screen.getByRole('table')).getAllByRole('row').slice(1).map(row => within(row).getAllByRole('cell')[0]!.textContent);

describe('DataTable row numbers', () => {
  it('puts a # column first and keeps counting across local pages', () => {
    render(<DataTable rows={rows(7)} columns={columns} filterable={false} previousTimestamp={null}/>);
    expect(within(screen.getByRole('table')).getAllByRole('columnheader')[0]).toHaveTextContent('#');
    expect(numbers()).toEqual(['1', '2', '3', '4', '5']);
    fireEvent.click(screen.getAllByRole('button').at(-1)!);
    expect(numbers()).toEqual(['6', '7']);
  });

  it('continues from the server page when the list is paginated by the API', () => {
    render(<DataTable rows={rows(3, 41)} columns={columns} externalPagination pagination={{ page: 3, per_page: 20 }} filterable={false} previousTimestamp={null}/>);
    expect(numbers()).toEqual(['41', '42', '43']);
  });
});

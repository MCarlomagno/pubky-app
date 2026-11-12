'use client';

import type { ReactNode } from 'react';
import { FilterHeader } from '@/atoms/Filter/Filter';
import { SideDrawer } from '@/molecules/SideDrawer/SideDrawer';
import styles from './Arena.module.css';

interface ArenaMobileFiltersProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  label: string;
  id?: string;
  children: ReactNode;
}

export function ArenaMobileFilters({ open, onOpenChange, title, label, id, children }: ArenaMobileFiltersProps) {
  return (
    <SideDrawer open={open} onOpenChangeAction={onOpenChange} position="left">
      <section id={id} aria-label={label} className={styles.mobileFilters}>
        <div className="mb-6">
          <FilterHeader title={title} />
        </div>
        {children}
      </section>
    </SideDrawer>
  );
}

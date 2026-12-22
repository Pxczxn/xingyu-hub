import type AdminResponsiveTable from '@/components/AdminResponsiveTable.vue'

declare module 'vue' {
  export interface GlobalComponents {
    AdminResponsiveTable: typeof AdminResponsiveTable
  }
}

export {}

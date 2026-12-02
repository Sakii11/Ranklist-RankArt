import type { Tier } from '../types'
import { uid } from './utils'

export interface TierTemplate {
  key: string
  label: string
  description: string
  tiers: { label: string; color: string }[]
}

export const TIER_TEMPLATES: TierTemplate[] = [
  {
    key: 'default',
    label: '夯 → 拉',
    description: '5 档',
    tiers: [
      { label: '夯', color: '#ef4444' },
      { label: '顶级', color: '#f97316' },
      { label: '人上人', color: '#eab308' },
      { label: 'NPC', color: '#64748b' },
      { label: '拉', color: '#3b82f6' },
    ],
  },
  {
    key: 'sabcd',
    label: 'S / A / B / C / D',
    description: '5 档',
    tiers: [
      { label: 'S', color: '#ef4444' },
      { label: 'A', color: '#f97316' },
      { label: 'B', color: '#eab308' },
      { label: 'C', color: '#64748b' },
      { label: 'D', color: '#3b82f6' },
    ],
  },
  {
    key: 'four',
    label: '夯 / 良 / 平 / 拉',
    description: '4 档',
    tiers: [
      { label: '夯', color: '#ef4444' },
      { label: '良', color: '#f97316' },
      { label: '平', color: '#eab308' },
      { label: '拉', color: '#64748b' },
    ],
  },
  {
    key: 'three',
    label: '神 / 一般 / 拉',
    description: '3 档',
    tiers: [
      { label: '神', color: '#ef4444' },
      { label: '一般', color: '#eab308' },
      { label: '拉', color: '#64748b' },
    ],
  },
  {
    key: 'six',
    label: '夯 / 强 / 良 / 中 / 弱 / 拉',
    description: '6 档',
    tiers: [
      { label: '夯', color: '#ef4444' },
      { label: '强', color: '#f97316' },
      { label: '良', color: '#eab308' },
      { label: '中', color: '#22c55e' },
      { label: '弱', color: '#64748b' },
      { label: '拉', color: '#3b82f6' },
    ],
  },
  {
    key: 't0t4',
    label: 'T0 / T1 / T2 / T3 / T4',
    description: '5 档',
    tiers: [
      { label: 'T0', color: '#ef4444' },
      { label: 'T1', color: '#f97316' },
      { label: 'T2', color: '#eab308' },
      { label: 'T3', color: '#64748b' },
      { label: 'T4', color: '#3b82f6' },
    ],
  },
]

export interface ColorPalette {
  key: string
  label: string
  colors: string[]
}

export const COLOR_PALETTES: ColorPalette[] = [
  {
    key: 'classic',
    label: '经典',
    colors: ['#ef4444', '#f97316', '#eab308', '#64748b', '#3b82f6'],
  },
  {
    key: 'warm',
    label: '暖色',
    colors: ['#dc2626', '#ea580c', '#f59e0b', '#84cc16', '#14b8a6', '#0ea5e9'],
  },
  {
    key: 'cool',
    label: '冷色',
    colors: ['#7c3aed', '#2563eb', '#0891b2', '#059669', '#64748b'],
  },
  {
    key: 'morandi',
    label: '莫兰迪',
    colors: ['#a86b6b', '#b98b6e', '#c7b27a', '#8a9a86', '#6d7f8b'],
  },
  {
    key: 'mono',
    label: '黑白',
    colors: ['#111827', '#374151', '#6b7280', '#9ca3af', '#e5e7eb'],
  },
  {
    key: 'candy',
    label: '糖果',
    colors: ['#f472b6', '#c084fc', '#60a5fa', '#34d399', '#fbbf24', '#fb7185'],
  },
  {
    key: 'neon',
    label: '霓虹',
    colors: ['#ff2d8d', '#c026d3', '#7c3aed', '#2563eb', '#06b6d4', '#22c55e'],
  },
  {
    key: 'retro',
    label: '复古',
    colors: ['#7c2d12', '#b45309', '#a16207', '#4d7c0f', '#0f766e', '#4c1d95'],
  },
  {
    key: 'forest',
    label: '森林',
    colors: ['#14532d', '#166534', '#15803d', '#65a30d', '#84cc16', '#94a3b8'],
  },
  {
    key: 'ocean',
    label: '海洋',
    colors: ['#0c4a6e', '#075985', '#0369a1', '#0891b2', '#06b6d4', '#94a3b8'],
  },
  {
    key: 'sunset',
    label: '日落',
    colors: ['#7f1d1d', '#dc2626', '#f97316', '#f59e0b', '#fbbf24', '#fde68a'],
  },
  {
    key: 'sakura',
    label: '樱花',
    colors: ['#831843', '#be185d', '#db2777', '#f472b6', '#f9a8d4', '#fbcfe8'],
  },
  {
    key: 'contrast',
    label: '高对比',
    colors: ['#dc2626', '#16a34a', '#2563eb', '#9333ea', '#111827', '#f59e0b'],
  },
]

export function tiersFromTemplate(template: TierTemplate): Tier[] {
  return template.tiers.map((tier) => ({
    id: uid('t'),
    label: tier.label,
    color: tier.color,
    collapsed: false,
  }))
}

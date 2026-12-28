import { Button, Chip } from '@heroui/react'
import type { Issue, ValidationResult } from '../core'
import { cx } from './common'

interface Props {
  validation: ValidationResult
  onJump?: (path: string) => void
  onUnifySymbols?: () => void
}

function IssueRow({ issue, onJump }: { issue: Issue; onJump?: (path: string) => void }) {
  const color =
    issue.severity === 'error' ? 'text-rose-300' : issue.severity === 'warning' ? 'text-amber-200' : 'text-slate-400'
  const icon = issue.severity === 'error' ? '✗' : issue.severity === 'warning' ? '⚠' : '·'
  return (
    <button
      type="button"
      onClick={() => onJump?.(issue.path)}
      className="flex w-full items-start gap-2 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 text-left transition-colors hover:border-indigo-400/30 hover:bg-white/[0.05]"
      title={onJump ? '点击定位到对应键盘段 / 键位' : undefined}
    >
      <span className={cx('mt-0.5 shrink-0 text-xs', color)}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs leading-relaxed text-slate-200">{issue.message}</span>
        <span className="mt-0.5 block truncate font-mono text-[10px] text-slate-500">
          {issue.path || '/'} · {issue.code}
        </span>
      </span>
    </button>
  )
}

export function ValidationPanel({ validation, onJump, onUnifySymbols }: Props) {
  const { errors, warnings, hints } = validation
  const symbolMismatches = warnings.filter((w) => w.code === 'symbol-mismatch')
  const allEmpty = errors.length === 0 && warnings.length === 0 && hints.length === 0

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Chip size="sm" variant="soft" color={errors.length ? 'danger' : 'success'}>
          <Chip.Label>{errors.length ? `${errors.length} 个错误` : '无错误'}</Chip.Label>
        </Chip>
        <Chip size="sm" variant="soft" color={warnings.length ? 'warning' : 'default'}>
          <Chip.Label>{warnings.length} 个警告</Chip.Label>
        </Chip>
        <Chip size="sm" variant="soft" color="default">
          <Chip.Label>{hints.length} 条提示</Chip.Label>
        </Chip>
        <span className="text-[11px] text-slate-500">
          校验语义对齐 XimeGboard 1.5.0（KeysConfigHelper 解析规则）
        </span>
        {symbolMismatches.length && onUnifySymbols ? (
          <Button size="sm" variant="primary" onPress={onUnifySymbols} className="ml-auto">
            统一上滑/长按符号（{symbolMismatches.length} 处）
          </Button>
        ) : null}
      </div>

      {symbolMismatches.length ? (
        <div className="rounded-xl border border-amber-400/25 bg-amber-400/[0.08] px-3 py-2 text-xs text-amber-100">
          <div className="font-medium">符号一致性提示</div>
          <div className="mt-0.5 text-[11px] leading-relaxed text-amber-200/90">
            本项目要求「上滑符号 = 长按符号」（长按为单符号的键位）。默认基座中 m 键上滑为「\」、长按为「、」，
            建议点击「统一上滑/长按符号」以 swipe_up 为准同步长按首项（保留智能引号等特殊动作）。
          </div>
        </div>
      ) : null}

      {allEmpty ? (
        <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-4 py-6 text-center text-sm text-emerald-200">
          校验通过，且没有警告或提示。配置可安全导出到 XimeGboard ≥ 1.5.0。
        </div>
      ) : null}

      {errors.length ? (
        <div>
          <div className="mb-1.5 text-xs font-semibold text-rose-300">错误（会导致配置无法解析或行为异常）</div>
          <div className="space-y-1">{errors.map((e, i) => <IssueRow key={`e-${i}`} issue={e} onJump={onJump} />)}</div>
        </div>
      ) : null}
      {warnings.length ? (
        <div>
          <div className="mb-1.5 text-xs font-semibold text-amber-300">警告（配置会被忽略 / 行为与预期不符）</div>
          <div className="space-y-1">{warnings.map((e, i) => <IssueRow key={`w-${i}`} issue={e} onJump={onJump} />)}</div>
        </div>
      ) : null}
      {hints.length ? (
        <div>
          <div className="mb-1.5 text-xs font-semibold text-slate-400">提示</div>
          <div className="space-y-1">{hints.map((e, i) => <IssueRow key={`h-${i}`} issue={e} onJump={onJump} />)}</div>
        </div>
      ) : null}
    </div>
  )
}

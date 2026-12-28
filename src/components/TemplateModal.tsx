import { Button, Card, Chip, Modal } from '@heroui/react'
import { TARGET_APP, TARGET_CONSTRAINT, TEMPLATE_LIST } from '../core'

interface Props {
  open: boolean
  currentTemplateId: string | null
  onClose: () => void
  onPick: (templateId: string) => void
}

export function TemplateModal({ open, currentTemplateId, onClose, onPick }: Props) {
  return (
    <Modal
      isOpen={open}
      onOpenChange={(isOpen: boolean) => {
        if (!isOpen) onClose()
      }}
    >
      <Modal.Backdrop>
        <Modal.Container>
          <Modal.Dialog className="max-w-2xl">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>选择模板</Modal.Heading>
              <p className="mt-1 text-xs text-slate-500">
                模板基于 {TARGET_APP} {TARGET_CONSTRAINT} 的内置默认布局，切换模板会替换当前编辑内容。
              </p>
            </Modal.Header>
            <Modal.Body>
              <div className="space-y-3">
                {TEMPLATE_LIST.map((t) => (
                  <Card key={t.id} className="border border-white/10 bg-white/[0.03]">
                    <Card.Content className="flex items-start justify-between gap-4 p-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-white">{t.name}</span>
                          <code className="text-[11px] text-slate-500">{t.id}</code>
                          {(t.badges ?? []).map((b) => (
                            <Chip key={b} size="sm" variant="soft" color={b === '推荐' ? 'accent' : 'default'}>
                              <Chip.Label>{b}</Chip.Label>
                            </Chip>
                          ))}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">{t.description}</p>
                      </div>
                      <Button
                        size="sm"
                        variant={t.id === currentTemplateId ? 'secondary' : 'primary'}
                        onPress={() => onPick(t.id)}
                        className="shrink-0"
                      >
                        {t.id === currentTemplateId ? '重新载入' : '使用'}
                      </Button>
                    </Card.Content>
                  </Card>
                ))}
              </div>
            </Modal.Body>
            <Modal.Footer>
              <Button size="sm" variant="ghost" onPress={onClose}>
                关闭
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  )
}

import { CheckCircle2, XCircle } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui';
import type { QuestionWithRelations } from '@/types/database';

interface QuestionPreviewModalProps {
  open: boolean;
  onClose: () => void;
  question: QuestionWithRelations | null;
}

export function QuestionPreviewModal({ open, onClose, question }: QuestionPreviewModalProps) {
  if (!question) return null;

  const options = question.question_options ?? [];
  const sortedOptions = [...options].sort((a, b) => a.display_order - b.display_order);

  return (
    <Modal open={open} onClose={onClose} title="Question Preview" size="lg">
      <div className="space-y-5">
        {/* Meta badges */}
        <div className="flex flex-wrap gap-2">
          <Badge variant="info">{question.question_type === 'mcq' ? 'MCQ' : 'True/False'}</Badge>
          <Badge variant="neutral">{question.difficulty}</Badge>
          <Badge variant="neutral">{question.marks} marks</Badge>
          {question.negative_marks > 0 && <Badge variant="warning">-{question.negative_marks} neg</Badge>}
          {question.board && <Badge variant="neutral">{question.board.name}</Badge>}
          {question.class_level && <Badge variant="neutral">{question.class_level.name}</Badge>}
          {question.subject && <Badge variant="neutral">{question.subject.name}</Badge>}
          {question.is_active ? <Badge variant="success">Active</Badge> : <Badge variant="error">Inactive</Badge>}
        </div>

        {/* Question text */}
        <div className="rounded-lg border border-navy-700 bg-navy-900/40 p-4">
          <p className="text-sm font-medium text-white leading-relaxed">{question.question_text}</p>
          {question.question_text_asm && (
            <p className="mt-2 text-sm text-navy-300 leading-relaxed">{question.question_text_asm}</p>
          )}
          {question.question_text_hin && (
            <p className="mt-2 text-sm text-navy-300 leading-relaxed">{question.question_text_hin}</p>
          )}
        </div>

        {/* Image */}
        {question.image_url && (
          <div className="rounded-lg border border-navy-700 overflow-hidden">
            <img src={question.image_url} alt="Question" className="max-h-64 w-auto" />
          </div>
        )}

        {/* Options */}
        <div className="space-y-2">
          {sortedOptions.map((opt) => (
            <div key={opt.id} className={`flex items-center gap-3 rounded-lg border p-3 ${
              opt.is_correct
                ? 'border-success-500/40 bg-success-500/10'
                : 'border-navy-700 bg-navy-900/20'
            }`}>
              <div className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                opt.is_correct ? 'bg-success-500/20 text-success-400' : 'bg-navy-800 text-navy-400'
              }`}>
                {opt.option_label || String.fromCharCode(65 + opt.display_order)}
              </div>
              <span className={`flex-1 text-sm ${opt.is_correct ? 'text-success-400' : 'text-navy-300'}`}>
                {opt.option_text}
              </span>
              {opt.is_correct ? (
                <CheckCircle2 className="h-5 w-5 text-success-400 flex-shrink-0" />
              ) : (
                <XCircle className="h-5 w-5 text-navy-600 flex-shrink-0" />
              )}
            </div>
          ))}
        </div>

        {/* Explanation */}
        {question.explanation && (
          <div className="rounded-lg border border-navy-700 bg-navy-900/30 p-4">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-navy-500">Explanation</p>
            <p className="text-sm text-navy-300">{question.explanation}</p>
            {question.explanation_asm && <p className="mt-2 text-sm text-navy-400">{question.explanation_asm}</p>}
            {question.explanation_hin && <p className="mt-2 text-sm text-navy-400">{question.explanation_hin}</p>}
          </div>
        )}

        {/* Admin note */}
        <p className="text-xs text-navy-500">
          Correct answer is highlighted in green. Students will not see which option is correct until after submitting their test.
        </p>
      </div>
    </Modal>
  );
}

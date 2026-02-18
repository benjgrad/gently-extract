import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { DocumentType, FieldDefinition, ClassificationConfig } from '@/types/api';

interface SchemaFormProps {
  initial?: DocumentType;
  onSubmit: (data: {
    name: string;
    description: string;
    classification_config: ClassificationConfig;
    extraction_schema: { fields: FieldDefinition[] };
  }) => Promise<void>;
  onCancel: () => void;
}

function TagInput({ values, onChange, placeholder }: { values: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [input, setInput] = useState('');

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && input.trim()) {
      e.preventDefault();
      if (!values.includes(input.trim())) {
        onChange([...values, input.trim()]);
      }
      setInput('');
    }
    if (e.key === 'Backspace' && !input && values.length > 0) {
      onChange(values.slice(0, -1));
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-input px-2 py-1.5 focus-within:ring-1 focus-within:ring-ring">
      {values.map((v, i) => (
        <Badge key={i} variant="secondary" className="gap-1 text-xs">
          {v}
          <button
            type="button"
            className="ml-0.5 text-muted-foreground hover:text-foreground"
            onClick={() => onChange(values.filter((_, j) => j !== i))}
          >
            &times;
          </button>
        </Badge>
      ))}
      <input
        className="min-w-[120px] flex-1 border-none bg-transparent py-0.5 text-sm outline-none placeholder:text-muted-foreground"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={values.length === 0 ? placeholder : ''}
      />
    </div>
  );
}

function FieldRow({
  field,
  onChange,
  onRemove,
}: {
  field: FieldDefinition;
  onChange: (f: FieldDefinition) => void;
  onRemove: () => void;
}) {
  const update = (key: keyof FieldDefinition, value: unknown) => {
    const updated = { ...field, [key]: value };
    if (key === 'type' && value === 'array' && !field.items) {
      updated.items = { fields: [{ name: '', type: 'string', required: true, description: '' }] };
    }
    if (key === 'type' && value !== 'array') {
      delete updated.items;
    }
    onChange(updated);
  };

  const updateSubField = (idx: number, sf: FieldDefinition) => {
    if (!field.items) return;
    onChange({
      ...field,
      items: { fields: field.items.fields.map((f, i) => (i === idx ? sf : f)) },
    });
  };

  const addSubField = () => {
    onChange({
      ...field,
      items: {
        fields: [...(field.items?.fields ?? []), { name: '', type: 'string', required: false, description: '' }],
      },
    });
  };

  const removeSubField = (idx: number) => {
    if (!field.items) return;
    onChange({
      ...field,
      items: { fields: field.items.fields.filter((_, i) => i !== idx) },
    });
  };

  return (
    <div>
      <div className="flex items-center gap-2">
        <Input
          className="flex-[2]"
          placeholder="Field name"
          value={field.name}
          onChange={(e) => update('name', e.target.value)}
        />
        <Select value={field.type} onValueChange={(v) => update('type', v)}>
          <SelectTrigger className="w-[100px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="string">string</SelectItem>
            <SelectItem value="number">number</SelectItem>
            <SelectItem value="date">date</SelectItem>
            <SelectItem value="boolean">boolean</SelectItem>
            <SelectItem value="array">array</SelectItem>
          </SelectContent>
        </Select>
        <label className="flex shrink-0 items-center gap-1.5 text-xs">
          <input
            type="checkbox"
            checked={field.required}
            onChange={(e) => update('required', e.target.checked)}
            className="rounded"
          />
          Required
        </label>
        <Input
          className="flex-[3]"
          placeholder="Description"
          value={field.description}
          onChange={(e) => update('description', e.target.value)}
        />
        <Button type="button" variant="ghost" size="sm" onClick={onRemove} className="text-destructive hover:text-destructive">
          &times;
        </Button>
      </div>

      {field.type === 'array' && (
        <div className="mt-2 ml-6 rounded-md border-l-2 border-primary/30 bg-muted/30 p-3">
          <span className="text-xs font-medium text-muted-foreground">Array item fields:</span>
          <div className="mt-2 space-y-2">
            {(field.items?.fields ?? []).map((sf, si) => (
              <div key={si} className="flex items-center gap-2">
                <Input
                  className="flex-[2]"
                  placeholder="Sub-field name"
                  value={sf.name}
                  onChange={(e) => updateSubField(si, { ...sf, name: e.target.value })}
                />
                <Select value={sf.type} onValueChange={(v) => updateSubField(si, { ...sf, type: v as FieldDefinition['type'] })}>
                  <SelectTrigger className="w-[100px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="string">string</SelectItem>
                    <SelectItem value="number">number</SelectItem>
                    <SelectItem value="date">date</SelectItem>
                    <SelectItem value="boolean">boolean</SelectItem>
                  </SelectContent>
                </Select>
                <label className="flex shrink-0 items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={sf.required}
                    onChange={(e) => updateSubField(si, { ...sf, required: e.target.checked })}
                    className="rounded"
                  />
                  Req
                </label>
                <Input
                  className="flex-[3]"
                  placeholder="Description"
                  value={sf.description}
                  onChange={(e) => updateSubField(si, { ...sf, description: e.target.value })}
                />
                <Button type="button" variant="ghost" size="sm" onClick={() => removeSubField(si)} className="text-destructive hover:text-destructive">
                  &times;
                </Button>
              </div>
            ))}
          </div>
          <Button type="button" variant="outline" size="sm" className="mt-2" onClick={addSubField}>
            + Sub-field
          </Button>
        </div>
      )}
    </div>
  );
}

export default function SchemaForm({ initial, onSubmit, onCancel }: SchemaFormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [keywords, setKeywords] = useState<string[]>(initial?.classification_config?.keywords ?? []);
  const [structuralPatterns, setStructuralPatterns] = useState<string[]>(initial?.classification_config?.structural_patterns ?? []);
  const [negativeIndicators, setNegativeIndicators] = useState<string[]>(initial?.classification_config?.negative_indicators ?? []);
  const [expectedSections, setExpectedSections] = useState<string[]>(initial?.classification_config?.expected_sections ?? []);
  const [fields, setFields] = useState<FieldDefinition[]>(
    initial?.extraction_schema?.fields ?? [{ name: '', type: 'string', required: true, description: '' }]
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await onSubmit({
        name: name.trim(),
        description: description.trim(),
        classification_config: { keywords, structural_patterns: structuralPatterns, negative_indicators: negativeIndicators, expected_sections: expectedSections },
        extraction_schema: {
          fields: fields.filter((f) => f.name.trim()).map((f) => {
            const cleaned: FieldDefinition = { name: f.name.trim(), type: f.type, required: f.required, description: f.description.trim() };
            if (f.type === 'array' && f.items) {
              cleaned.items = { fields: f.items.fields.filter((sf) => sf.name.trim()) };
            }
            return cleaned;
          }),
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card>
      <CardContent className="pt-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <h3 className="text-lg font-semibold">
            {initial ? 'Edit Document Type' : 'Create Document Type'}
          </h3>

          {error && (
            <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <Label>Name</Label>
              <Input className="mt-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Invoice" required />
            </div>
            <div>
              <Label>Description</Label>
              <Input className="mt-1" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="A bill requesting payment..." required />
            </div>
          </div>

          <div>
            <Label>Keywords</Label>
            <p className="text-xs text-muted-foreground mt-0.5 mb-1">Terms that indicate this document type. Press Enter to add.</p>
            <TagInput values={keywords} onChange={setKeywords} placeholder="e.g. invoice, amount due, payment terms" />
          </div>

          <div>
            <Label>Structural Patterns</Label>
            <p className="text-xs text-muted-foreground mt-0.5 mb-1">Layout patterns that distinguish this type. Press Enter to add.</p>
            <TagInput values={structuralPatterns} onChange={setStructuralPatterns} placeholder="e.g. table of line items" />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <Label>Negative Indicators</Label>
              <p className="text-xs text-muted-foreground mt-0.5 mb-1">Terms that rule out this type.</p>
              <TagInput values={negativeIndicators} onChange={setNegativeIndicators} placeholder="e.g. purchase order, requisition" />
            </div>
            <div>
              <Label>Expected Sections</Label>
              <p className="text-xs text-muted-foreground mt-0.5 mb-1">Sections this type typically contains.</p>
              <TagInput values={expectedSections} onChange={setExpectedSections} placeholder="e.g. vendor_info, line_items" />
            </div>
          </div>

          <div>
            <Label>Extraction Schema Fields</Label>
            <p className="text-xs text-muted-foreground mt-0.5 mb-2">Fields to extract. Use "array" for repeating items.</p>
            <div className="space-y-2">
              {fields.map((f, i) => (
                <FieldRow
                  key={i}
                  field={f}
                  onChange={(updated) => setFields(fields.map((ff, j) => (j === i ? updated : ff)))}
                  onRemove={() => setFields(fields.filter((_, j) => j !== i))}
                />
              ))}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={() => setFields([...fields, { name: '', type: 'string', required: false, description: '' }])}
            >
              + Field
            </Button>
          </div>

          <div className="flex gap-2 pt-2">
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving...' : initial ? 'Update' : 'Create'}
            </Button>
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

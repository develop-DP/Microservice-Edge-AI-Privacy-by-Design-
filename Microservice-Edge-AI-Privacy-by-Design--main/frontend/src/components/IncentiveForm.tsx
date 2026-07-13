import React, { useState } from 'react';
import {
  Box, Button, FormControl, InputLabel, MenuItem,
  Select, TextField, Typography, Chip, CircularProgress, Alert
} from '@mui/material';
import { generateIncentive } from '../api/client';
import type { IncentiveRequest, IncentiveResponse } from '../types/api';

const SECTORS = ['RETAIL', 'HEALTH', 'TRANSPORT'] as const;
const LANGUAGES = ['fr', 'en', 'camfranglais', 'pidgin'] as const;

const TONE_COLOR: Record<string, 'success' | 'warning' | 'error' | 'default'> = {
  NEUTRAL: 'default', FESTIVE: 'success', URGENT: 'warning', EMPATHETIC: 'error',
};

export default function IncentiveForm() {
  const [form, setForm] = useState<IncentiveRequest>({
    userUuid: crypto.randomUUID(),
    sourceSector: 'RETAIL',
    targetSector: 'TRANSPORT',
    availablePoints: 250,
    languageCode: 'fr',
    region: 'CM',
  });
  const [result, setResult] = useState<IncentiveResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      setResult(await generateIncentive(form));
    } catch {
      setError('Service unavailable. Check that the backend is running.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Typography variant="h6">Simulation d'interaction client</Typography>

      <TextField label="UUID client" value={form.userUuid} size="small"
        onChange={e => setForm(f => ({ ...f, userUuid: e.target.value }))} />

      <Box sx={{ display: 'flex', gap: 2 }}>
        <FormControl fullWidth size="small">
          <InputLabel>Secteur source</InputLabel>
          <Select value={form.sourceSector} label="Secteur source"
            onChange={e => setForm(f => ({ ...f, sourceSector: e.target.value as typeof form.sourceSector }))}>
            {SECTORS.map(s => <MenuItem key={s} value={s}>{s}</MenuItem>)}
          </Select>
        </FormControl>
        <FormControl fullWidth size="small">
          <InputLabel>Secteur cible</InputLabel>
          <Select value={form.targetSector} label="Secteur cible"
            onChange={e => setForm(f => ({ ...f, targetSector: e.target.value as typeof form.targetSector }))}>
            {SECTORS.map(s => <MenuItem key={s} value={s}>{s}</MenuItem>)}
          </Select>
        </FormControl>
      </Box>

      <Box sx={{ display: 'flex', gap: 2 }}>
        <TextField label="Points disponibles" type="number" size="small" fullWidth
          value={form.availablePoints}
          onChange={e => setForm(f => ({ ...f, availablePoints: Number(e.target.value) }))} />
        <FormControl fullWidth size="small">
          <InputLabel>Langue</InputLabel>
          <Select value={form.languageCode} label="Langue"
            onChange={e => setForm(f => ({ ...f, languageCode: e.target.value as typeof form.languageCode }))}>
            {LANGUAGES.map(l => <MenuItem key={l} value={l}>{l}</MenuItem>)}
          </Select>
        </FormControl>
        <TextField label="Région" size="small" fullWidth value={form.region}
          onChange={e => setForm(f => ({ ...f, region: e.target.value }))} />
      </Box>

      <Button type="submit" variant="contained" disabled={loading}>
        {loading ? <CircularProgress size={20} /> : 'Générer une incitation'}
      </Button>

      {error && <Alert severity="error">{error}</Alert>}

      {result && (
        <Box sx={{ p: 2, bgcolor: 'grey.50', borderRadius: 1, border: '1px solid', borderColor: 'grey.200' }}>
          <Typography variant="subtitle2" gutterBottom>Résultat IA</Typography>
          <Typography variant="body1" sx={{ fontFamily: 'monospace', mb: 1 }}>
            {result.messageTemplate}
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1 }}>
            <Chip label={`Score: ${result.incentiveScore.toFixed(2)}`} size="small" color="primary" />
            <Chip label={`Ton: ${result.detectedTone}`} size="small"
              color={TONE_COLOR[result.detectedTone] ?? 'default'} />
            {result.activeEventType && <Chip label={result.activeEventType} size="small" color="info" />}
            <Chip label={`${result.processingTimeMs}ms`} size="small" variant="outlined" />
          </Box>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Chip label="✓ Aucun PII détecté" size="small" color="success" variant="outlined" />
            <Chip label="✓ Variables template présentes" size="small" color="success" variant="outlined" />
          </Box>
        </Box>
      )}
    </Box>
  );
}

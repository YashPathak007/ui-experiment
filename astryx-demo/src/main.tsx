import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Button,
  IconButton,
  Switch,
  Slider,
  TextInput,
  Selector,
  ProgressBar,
  Badge,
  Card,
  Toast,
  Dialog,
  SegmentedControl,
  Avatar,
  AvatarGroup,
  Tooltip,
} from '../../../packages/core/dist/index.js';

function Demo() {
  const [dark, setDark] = useState(false);
  const [volume, setVolume] = useState(42);
  const [name, setName] = useState('Astryx');
  const [mode, setMode] = useState('Auto');
  const [progress, setProgress] = useState(64);
  const [toastOpen, setToastOpen] = useState(false);

  useEffect(() => {
    const body = document.body;
    if (dark) body.classList.add('dark');
    else body.classList.remove('dark');
  }, [dark]);

  return (
    <div style={{ fontFamily: 'Segoe UI, system-ui, sans-serif', padding: 32, maxWidth: 860, margin: '0 auto' }}>
      <h1 style={{ fontSize: 26, marginBottom: 4 }}>Astryx Demo</h1>
      <p style={{ opacity: 0.65, marginTop: 0 }}>
        Built with real components from Meta's Astryx design system — React 19 + StyleX.
      </p>

      <Card title="Theme">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span>Dark mode</span>
          <Switch checked={dark} onChange={setDark} />
        </div>
      </Card>

      <Card title="Controls">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <TextInput label="Name" value={name} onChange={setName} placeholder="Type something…" />
          <div>
            <div style={{ marginBottom: 6 }}>Volume — {volume}%</div>
            <Slider value={volume} onChange={setVolume} min={0} max={100} />
          </div>
          <div>
            <div style={{ marginBottom: 6 }}>Mode</div>
            <SegmentedControl
              options={['Auto', 'Light', 'Dark']}
              value={mode}
              onChange={setMode}
            />
          </div>
        </div>
      </Card>

      <Card title="Data">
        <ProgressBar value={progress} max={100} label={`Loading… ${progress}%`} />
        <div style={{ marginTop: 12 }}>
          <Badge tone="positive">Ready</Badge>{' '}
          <Badge tone="warning">Beta</Badge>{' '}
          <Badge tone="neutral">v0.7.14</Badge>
        </div>
      </Card>

      <Card title="People">
        <AvatarGroup>
          <Avatar name="Yash" alt="Yash" />
          <Avatar name="Agent" alt="Agent" />
          <Avatar name="System" alt="System" />
        </AvatarGroup>
      </Card>

      <Card title="Actions">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Button onClick={() => setToastOpen(true)}>Show toast</Button>
          <Button variant="primary" onClick={() => setProgress((p) => Math.min(100, p + 8))}>Ramp progress</Button>
          <IconButton icon="⚙" label="Settings" aria-label="Settings" />
          <Tooltip content="This is a Tooltip">
            <Button variant="secondary">Hover me</Button>
          </Tooltip>
        </div>
      </Card>

      <Dialog open={false} onClose={() => {}} title="Dialog" content="A dialog from Astryx." />

      <Toast
        open={toastOpen}
        onClose={() => setToastOpen(false)}
        title="Toast!"
        content="Astryx components, live in your browser."
        tone="positive"
      />
    </div>
  );
}

createRoot(document.getElementById('root')).render(<Demo />);

import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../../../app/routes.js';
import ClusterLabels from '../components/ClusterLabels.jsx';
import CommandBar from '../components/CommandBar.jsx';
import HudControls from '../components/HudControls.jsx';
import StartButton from '../components/StartButton.jsx';
import StatusPill from '../components/StatusPill.jsx';
import SystemsPanel from '../components/SystemsPanel.jsx';
import { useNeuralScene } from '../hooks/useNeuralScene.js';
import { useSceneEvent } from '../hooks/useSceneEvent.js';
import { CLUSTER_CATALOG, isStartCommand, matchClustersForCommand } from '../../../shared/scene/clusterCatalog.js';
import './LandingPage.css';

const PROCESSING_MS = 2200;

/**
 * A QuantiMate kezdőoldala: élő 3D neurális háló, sci-fi HUD és a
 * középen elhelyezett „Kezdés” gomb, amely a dashboardra visz.
 */
export default function LandingPage() {
  const stageRef = useRef(null);
  const navigate = useNavigate();
  const { scene, status } = useNeuralScene(stageRef);

  const [hudVisible, setHudVisible] = useState(true);
  const [paused, setPaused] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(null);
  const [activity, setActivity] = useState('idle');
  const [feedback, setFeedback] = useState(null);
  const processingTimer = useRef(0);

  useSceneEvent(scene, 'focus', ({ index }) => setFocusedIndex(index));
  useEffect(() => () => window.clearTimeout(processingTimer.current), []);

  const resetView = useCallback(() => scene?.resetView(), [scene]);

  const start = useCallback(async () => {
    if (activity === 'launching') return;
    setActivity('launching');
    if (scene) await scene.launch();
    navigate(ROUTES.dashboard);
  }, [activity, navigate, scene]);

  const runCommand = useCallback(
    (text) => {
      if (isStartCommand(text)) {
        start();
        return;
      }
      const indices = matchClustersForCommand(text);
      const routed =
        indices.length === CLUSTER_CATALOG.length
          ? 'ALL SECTORS'
          : indices.map((index) => CLUSTER_CATALOG[index].name).join(' · ');
      scene?.think(indices);
      setActivity('processing');
      setFeedback({ id: Date.now(), text: `"${text}" → routed to ${routed}` });
      window.clearTimeout(processingTimer.current);
      processingTimer.current = window.setTimeout(() => setActivity('idle'), PROCESSING_MS);
    },
    [scene, start],
  );

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape' && focusedIndex !== null) resetView();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [focusedIndex, resetView]);

  useEffect(() => {
    scene?.setPaused(paused);
  }, [scene, paused]);

  const classes = ['qm-landing'];
  if (!hudVisible) classes.push('is-hud-hidden');
  if (activity === 'launching') classes.push('is-launching');

  return (
    <main className={classes.join(' ')} data-status={status}>
      <div ref={stageRef} className="qm-landing__stage" aria-hidden="true" />
      <div className="qm-landing__vignette" aria-hidden="true" />

      <div className="qm-hud">
        <ClusterLabels scene={scene} />
        <StartButton
          scene={scene}
          hidden={focusedIndex !== null || activity === 'launching'}
          onStart={start}
        />
        <header className="qm-brand">
          <h1 className="qm-brand__name">QUANTIMATE</h1>
          <p className="qm-brand__tagline">probabilistic market intelligence · v8.5</p>
        </header>
        <StatusPill status={activity === 'idle' ? 'idle' : activity} />
        <SystemsPanel />
        <CommandBar onCommand={runCommand} feedback={feedback} disabled={activity === 'launching'} />
      </div>

      <HudControls
        hudVisible={hudVisible}
        paused={paused}
        focused={focusedIndex !== null}
        onToggleHud={() => setHudVisible((value) => !value)}
        onTogglePause={() => setPaused((value) => !value)}
        onReset={resetView}
      />

      <div className="qm-landing__fade" aria-hidden="true" />
    </main>
  );
}

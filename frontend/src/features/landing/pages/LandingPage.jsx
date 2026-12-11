import { useRef } from 'react';
import { useNeuralScene } from '../hooks/useNeuralScene.js';
import './LandingPage.css';

/** A QuantiMate kezdőoldala: élő 3D neurális háló a teljes képernyőn. */
export default function LandingPage() {
  const stageRef = useRef(null);
  const { status } = useNeuralScene(stageRef);

  return (
    <main className="qm-landing" data-status={status}>
      <div ref={stageRef} className="qm-landing__stage" aria-hidden="true" />
      <div className="qm-landing__vignette" aria-hidden="true" />
    </main>
  );
}

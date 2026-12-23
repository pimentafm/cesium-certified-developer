import { useEffect, useRef, useState } from "react";
import type { Vehicle } from "../vehicle/vehicle";

const TIME_SCALES = [1, 2, 5];

const clockText = (seconds: number) => {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

/** Playback controls for the vehicle. */
export function VehiclePanel({ vehicle }: { vehicle: Vehicle }) {
  const [isPlaying, setPlaying] = useState(false);
  const [isFollowing, setFollowing] = useState(false);
  const [scale, setScale] = useState(1);
  const sliderRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);

  // Written straight to the page: this runs every frame.
  useEffect(
    () =>
      vehicle.onTime((seconds) => {
        sliderRef.current!.value = String(seconds);
        sliderRef.current!.setAttribute("aria-valuetext", clockText(seconds));
        timeRef.current!.textContent = clockText(seconds);
      }),
    [vehicle],
  );

  return (
    <section>
      <h2>Vehicle on route</h2>
      <button
        type="button"
        className="action"
        onClick={() => {
          vehicle.setPlaying(!isPlaying);
          setPlaying(!isPlaying);
        }}
      >
        {isPlaying ? "Pause" : "Play"}
      </button>
      <input
        ref={sliderRef}
        className="timeline"
        type="range"
        aria-label="Time in the lap"
        min={0}
        max={vehicle.duration}
        step={0.1}
        defaultValue={0}
        onInput={(e) => vehicle.seek(Number(e.currentTarget.value))}
      />
      <p className="lap">
        <span>
          <span ref={timeRef}>0:00</span> / {clockText(vehicle.duration)}
        </span>
        <span>{(vehicle.length / 1000).toFixed(2)} km lap</span>
      </p>
      <label>
        Speed
        <select
          value={scale}
          onChange={(e) => {
            const next = Number(e.target.value);
            vehicle.setTimeScale(next);
            setScale(next);
          }}
        >
          {TIME_SCALES.map((value) => (
            <option key={value} value={value}>
              {value === 1 ? "Real time (30 km/h)" : `${value}×`}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={isFollowing}
          onChange={(e) => {
            vehicle.setFollowing(e.target.checked);
            setFollowing(e.target.checked);
          }}
        />
        Follow with the camera
      </label>
    </section>
  );
}

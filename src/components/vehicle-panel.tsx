import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Vehicle } from "../vehicle/vehicle";
import { Select, Switch } from "./controls";

const TIME_SCALES = [1, 2, 5].map((scale) => ({
  value: String(scale),
  label: scale === 1 ? "Real time (30 km/h)" : `${scale}×`,
}));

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
        sliderRef.current!.style.setProperty("--fill", `${(seconds / vehicle.duration) * 100}%`);
        sliderRef.current!.setAttribute("aria-valuetext", clockText(seconds));
        timeRef.current!.textContent = clockText(seconds);
      }),
    [vehicle],
  );

  return (
    <section>
      <button
        type="button"
        className="action"
        onClick={() => {
          vehicle.setPlaying(!isPlaying);
          setPlaying(!isPlaying);
        }}
      >
        {isPlaying ? <Pause aria-hidden size={16} /> : <Play aria-hidden size={16} />}
        {isPlaying ? "Pause" : "Play"}
      </button>
      <input
        ref={sliderRef}
        className="slider"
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
      <Select
        label="Speed"
        value={String(scale)}
        options={TIME_SCALES}
        onChange={(next) => {
          vehicle.setTimeScale(Number(next));
          setScale(Number(next));
        }}
      />
      <Switch
        label="Follow with the camera"
        checked={isFollowing}
        onChange={(next) => {
          vehicle.setFollowing(next);
          setFollowing(next);
        }}
      />
    </section>
  );
}

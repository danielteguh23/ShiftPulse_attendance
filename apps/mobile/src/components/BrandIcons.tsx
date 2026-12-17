import React from 'react';
import type { ColorValue } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export interface IconProps {
  size?: number;
  color?: ColorValue;
  accent?: ColorValue;
}

/** Custom duotone editorial icons for ShiftPulse (replaces generic outline icons). */

export function PulseHomeIcon({
  size = 22,
  color = '#1C1917',
  accent = '#B45309',
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 10.5L12 4L20 10.5V19C20 20.1 19.1 21 18 21H6C4.9 21 4 20.1 4 19V10.5Z"
        fill={accent}
        fillOpacity={0.18}
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path
        d="M9.5 21V14.5C9.5 13.7 10.2 13 11 13H13C13.8 13 14.5 13.7 14.5 14.5V21"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function PulseHistoryIcon({
  size = 22,
  color = '#1C1917',
  accent = '#B45309',
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle
        cx={12}
        cy={12}
        r={8.5}
        fill={accent}
        fillOpacity={0.16}
        stroke={color}
        strokeWidth={2}
      />
      <Path
        d="M12 7.5V12L15.2 13.8"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function PulseRequestIcon({
  size = 22,
  color = '#1C1917',
  accent = '#B45309',
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x={4.5}
        y={3.5}
        width={15}
        height={17}
        rx={3}
        fill={accent}
        fillOpacity={0.16}
        stroke={color}
        strokeWidth={2}
      />
      <Path
        d="M8.5 9H15.5M8.5 13H15.5M8.5 16.5H12.5"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function PulseTeamIcon({
  size = 22,
  color = '#1C1917',
  accent = '#B45309',
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3L19 6.2V11.8C19 16.4 16 19.8 12 21C8 19.8 5 16.4 5 11.8V6.2L12 3Z"
        fill={accent}
        fillOpacity={0.18}
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path
        d="M9.2 12.2L11.2 14.2L15.2 10"
        stroke={color}
        strokeWidth={2.1}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function PulseSettingsIcon({
  size = 22,
  color = '#1C1917',
  accent = '#B45309',
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 7H20M4 17H20"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Circle
        cx={9}
        cy={7}
        r={2.8}
        fill={accent}
        stroke={color}
        strokeWidth={2}
      />
      <Circle
        cx={15}
        cy={17}
        r={2.8}
        fill={accent}
        stroke={color}
        strokeWidth={2}
      />
    </Svg>
  );
}

export function PulseScanIcon({
  size = 26,
  color = '#FFFFFF',
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 8V6.5C4 5.1 5.1 4 6.5 4H8M16 4H17.5C18.9 4 20 5.1 20 6.5V8M20 16V17.5C20 18.9 18.9 20 17.5 20H16M8 20H6.5C5.1 20 4 18.9 4 17.5V16"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <Circle cx={12} cy={10.5} r={2.6} fill={color} fillOpacity={0.28} stroke={color} strokeWidth={1.8} />
      <Path
        d="M8.5 16.5C9.3 15 10.5 14.3 12 14.3C13.5 14.3 14.7 15 15.5 16.5"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function PulseCalendarIcon({
  size = 22,
  color = '#1C1917',
  accent = '#B45309',
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x={3.5}
        y={5}
        width={17}
        height={15.5}
        rx={3}
        fill={accent}
        fillOpacity={0.14}
        stroke={color}
        strokeWidth={2}
      />
      <Path d="M3.5 10H20.5" stroke={color} strokeWidth={2} />
      <Path
        d="M8 3.2V6.5M16 3.2V6.5"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Circle cx={9} cy={14.5} r={1.3} fill={accent} />
      <Circle cx={15} cy={14.5} r={1.3} fill={color} />
    </Svg>
  );
}

export function PulsePayslipIcon({
  size = 22,
  color = '#1C1917',
  accent = '#166534',
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 4.5C5 3.7 5.7 3 6.5 3H17.5C18.3 3 19 3.7 19 4.5V20.5L16.3 18.8L13.7 20.5L11 18.8L8.3 20.5L5 18.5V4.5Z"
        fill={accent}
        fillOpacity={0.16}
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path
        d="M9 8.5H15M9 12.2H13.5"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function PulseOvertimeIcon({
  size = 22,
  color = '#1C1917',
  accent = '#B45309',
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle
        cx={11.5}
        cy={12.5}
        r={7.5}
        fill={accent}
        fillOpacity={0.14}
        stroke={color}
        strokeWidth={2}
      />
      <Path
        d="M11.5 8.5V12.5L14 14"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M17.5 4.5V8.5M15.5 6.5H19.5"
        stroke={accent}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function PulseLeaveIcon({
  size = 20,
  color = '#1C1917',
  accent = '#B45309',
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 4C6.8 4 3.5 7.4 3.5 11.5H20.5C20.5 7.4 17.2 4 12 4Z"
        fill={accent}
        fillOpacity={0.22}
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path
        d="M12 11.5V18C12 19.4 13 20.3 14.3 20.3C15.4 20.3 16.2 19.6 16.4 18.6"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function PulseAlertIcon({
  size = 20,
  color = '#991B1B',
  accent = '#DC2626',
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3.8L20.5 19H3.5L12 3.8Z"
        fill={accent}
        fillOpacity={0.18}
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path
        d="M12 9.5V13.5"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <Circle cx={12} cy={16.5} r={1.1} fill={color} />
    </Svg>
  );
}

export function PulseMegaphoneIcon({
  size = 20,
  color = '#1C1917',
  accent = '#B45309',
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4.5 10.5C4.5 9.7 5.2 9 6 9H9.5L17.5 5.2V16.8L9.5 13H6C5.2 13 4.5 12.3 4.5 11.5V10.5Z"
        fill={accent}
        fillOpacity={0.2}
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path
        d="M8.5 13.2L9.8 18.5"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function PulseBellIcon({
  size = 20,
  color = '#FAFAF9',
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6.5 10.5C6.5 7.4 8.9 5 12 5C15.1 5 17.5 7.4 17.5 10.5V14.8L19.2 17H4.8L6.5 14.8V10.5Z"
        fill={color}
        fillOpacity={0.18}
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path
        d="M10 19.5C10.5 20.3 11.2 20.7 12 20.7C12.8 20.7 13.5 20.3 14 19.5"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function PulseUserIcon({
  size = 21,
  color = '#FAFAF9',
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle
        cx={12}
        cy={8.5}
        r={3.5}
        fill={color}
        fillOpacity={0.22}
        stroke={color}
        strokeWidth={2}
      />
      <Path
        d="M5.5 19.2C6.8 16.4 9.1 15 12 15C14.9 15 17.2 16.4 18.5 19.2"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function PulseChevronIcon({
  size = 18,
  color = '#57534E',
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M9.5 6.5L15 12L9.5 17.5"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

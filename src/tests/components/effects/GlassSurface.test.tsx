import { fireEvent, render } from '@testing-library/react-native';
import { StyleSheet, Text, type ViewStyle } from 'react-native';

import { GlassIconButton } from '@/components/GlassIconButton';
import { GlassSurface, supportsLiquidGlass } from '@/components/effects/GlassSurface';

let mockLiquidGlass: boolean | Error = false;

jest.mock('expo-glass-effect', () => {
  const { createElement } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    GlassView: (props: object) => createElement(View, { ...props, glass: true }),
    isLiquidGlassAvailable: () => {
      if (mockLiquidGlass instanceof Error) throw mockLiquidGlass;
      return mockLiquidGlass;
    },
  };
});
jest.mock('expo-blur', () => {
  const { createElement } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return { BlurView: (props: object) => createElement(View, { ...props, testID: 'blur' }) };
});

describe('GlassSurface', () => {
  it('uses the native Liquid Glass view when available', async () => {
    mockLiquidGlass = true;
    const view = await render(
      <GlassSurface testID="s" interactive>
        <Text>hi</Text>
      </GlassSurface>
    );
    const node = view.getByTestId('s');
    expect(node.props.glass).toBe(true);
    expect(node.props.isInteractive).toBe(true);
    expect(node.props.glassEffectStyle).toBe('regular');
    expect(StyleSheet.flatten(node.props.style)).toMatchObject({ borderRadius: 999 });
    expect(view.queryByTestId('blur')).toBeNull();
    expect(view.getByText('hi')).toBeTruthy();
  });

  it('falls back to a blurred pill when Liquid Glass is unavailable', async () => {
    mockLiquidGlass = false;
    expect(supportsLiquidGlass()).toBe(false);
    const view = await render(<GlassSurface testID="s" />);
    expect(view.getByTestId('blur')).toBeTruthy();
    expect(StyleSheet.flatten(view.getByTestId('s').props.style)).toMatchObject({
      borderRadius: 999,
      overflow: 'hidden',
      borderWidth: 1,
    });
  });

  it('tints the native glass, and paints the fallback solid', async () => {
    mockLiquidGlass = true;
    const glass = await render(<GlassSurface testID="s" tintColor="#111111" />);
    expect(glass.getByTestId('s').props.tintColor).toBe('#111111');

    mockLiquidGlass = false;
    const fallback = await render(<GlassSurface testID="s" tintColor="#111111" />);
    expect(StyleSheet.flatten(fallback.getByTestId('s').props.style)).toMatchObject({
      backgroundColor: '#111111',
    });
    expect(fallback.queryByTestId('blur')).toBeNull();
  });

  it('uses a more opaque fallback backing for text panels', async () => {
    mockLiquidGlass = false;
    const plain = await render(<GlassSurface testID="plain" />);
    const opaque = await render(<GlassSurface testID="opaque" opaque />);
    const bg = (node: { props: Record<string, unknown> }) =>
      StyleSheet.flatten(node.props.style as ViewStyle).backgroundColor;
    expect(bg(opaque.getByTestId('opaque'))).not.toBe(bg(plain.getByTestId('plain')));
  });

  it('falls back when the native module is missing', () => {
    mockLiquidGlass = new Error('no native module');
    expect(supportsLiquidGlass()).toBe(false);
  });
});

describe('GlassIconButton', () => {
  it('is an accessible interactive glass button', async () => {
    mockLiquidGlass = true;
    const onPress = jest.fn();
    const view = await render(
      <GlassIconButton
        testID="add"
        accessibilityLabel="Add new item"
        expanded={false}
        icon={<Text>+</Text>}
        onPress={onPress}
      />
    );
    const pressable = view.getByRole('button', { name: 'Add new item' });
    expect(pressable.props.accessibilityState).toMatchObject({ expanded: false, disabled: false });
    expect(StyleSheet.flatten(pressable.props.style)).toMatchObject({ width: 48, height: 48 });
    await fireEvent.press(view.getByTestId('add'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

import { InputShuffle, type InputShuffleProps } from 'tweeq';
import { RiveIcon } from './RiveIcon';

/** Tweeq's InputShuffle with its die drawn by the "Icon/dice" artboard when there is one. */
export function ShuffleButton<T>(props: InputShuffleProps<T>) {
  return (
    <span className="rive-icon rive-shuffle">
      <InputShuffle {...props} />
      <RiveIcon artboard="Icon/dice" />
    </span>
  );
}

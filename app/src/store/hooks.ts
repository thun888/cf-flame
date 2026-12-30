import { useDispatch as useReduxDispatch } from "react-redux";
import type { AppDispatch } from "./store";

/** Typed dispatch hook that understands our redux-thunk action creators. */
export const useDispatch = (): AppDispatch => useReduxDispatch() as AppDispatch;

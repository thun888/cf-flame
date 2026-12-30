import { applyMiddleware, createStore } from "redux";
import thunk from "redux-thunk";
import type { ThunkDispatch } from "redux-thunk";
import type { Action } from "./actions";
import { reducers } from "./reducers";
import type { State } from "./reducers";
import { createPersistenceMiddleware } from "./middleware/persistence";

export type AppDispatch = ThunkDispatch<State, unknown, Action> & ((action: any) => any);

export const store = createStore(reducers, applyMiddleware(thunk, createPersistenceMiddleware()));

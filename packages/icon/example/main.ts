import "./style.css";
import { mount } from "./app";

const unmount = mount(document.getElementById("app")!);
if (import.meta.hot) import.meta.hot.dispose(unmount);

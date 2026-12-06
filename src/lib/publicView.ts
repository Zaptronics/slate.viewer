// What a visitor of a space shared on the web may see (Metatrash 0.121.0): the server's file list says
// "history": false when the space keeps its History to its members, and the app then leaves out every way
// to open it (the History section, its menu item and shortcut). Members and the owner never get the flag.

import { writable } from 'svelte/store';

export const historyHidden = writable(false);

import { createContext, useContext } from 'react';
/** UI hint only. Every command is authorized again by the API. */
export const StaffAuthority = createContext(false);
export const useOwnerAuthority = () => useContext(StaffAuthority);

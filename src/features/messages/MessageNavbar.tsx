import { Link, NavLeft, NavRight, NavTitle, Navbar } from "framework7-react";
import Icon from "../../components/ui/Icon";
import { go } from "../../lib/nav";

export default function MessageNavbar({ title, compose = false }: { title: string; compose?: boolean }) {
  return (
    <Navbar>
      <NavLeft>
        <Link back iconOnly aria-label="Back"><Icon name="arrow-left" size={20} /></Link>
      </NavLeft>
      <NavTitle className="font-serif">{title}</NavTitle>
      {compose && (
        <NavRight>
          <Link iconOnly aria-label="New message" onClick={() => go("/messages/new/")}><Icon name="pencil-simple-line" size={20} /></Link>
        </NavRight>
      )}
    </Navbar>
  );
}

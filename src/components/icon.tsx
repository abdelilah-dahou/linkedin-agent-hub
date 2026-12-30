// Carmin's line icons: 24px grid, 1.75 stroke, coloured by the text around them.
const paths = {
  "alert-circle": "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7.5V13M12 16.5h.01",
  "alert-triangle": "M12 3.5L2.5 20h19L12 3.5zM12 10v4.5M12 17.5h.01",
  "check-circle": "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM8 12.5l2.75 2.75L16 10",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v5M12 8h.01",
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width={20}
      height={20}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="block flex-none"
      aria-hidden
    >
      <path d={paths[name]} />
    </svg>
  );
}

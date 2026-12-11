"""Start script for the packaged app (PyInstaller)."""
import multiprocessing

from g7bridge.__main__ import main

if __name__ == '__main__':
    multiprocessing.freeze_support()
    main()

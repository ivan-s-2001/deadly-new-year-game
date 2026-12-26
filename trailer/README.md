# Трейлер «Смертельный Новый год» (18+)

49-секундная режиссура: снег, заснеженный пансионат, праздничный стол, знакомство с героями и сценой, 12 авторских испытаний, финальная гонка. В ролике демонстрационные задания и условные результаты, а не настоящие вопросы игровой партии. Не запись браузера: авторский монтаж и анимация оригинальных спрайтов.

## Воспроизведение

Требуются Python 3.11+, Pillow, NumPy и FFmpeg с libx264/AAC. Из корня репозитория:

```bash
pip install Pillow numpy
python trailer/render_trailer.py
python trailer/render_sound.py
ffmpeg -i trailer/picture.mp4 -i trailer/sound.wav -map 0:v:0 -map 1:a:0 -c:v copy -af 'loudnorm=I=-16:LRA=10:TP=-1.5' -ar 48000 -c:a aac -b:a 192k -shortest -movflags +faststart DeadlyNewYear-trailer.mp4
```

`python trailer/render_trailer.py --preview` создаёт раскадровку кадров в `trailer/stills/` и `trailer/storyboard.jpg`. Графика оригинальная (включая новые изображения экстерьера и стола). Музыка и эффекты оригинальные, композиция и монтаж звука описаны в скрипте `render_sound.py`; никаких заимствованных мелодий. Шрифты Merriweather, Inter, Oswald — SIL Open Font License 1.1, тексты лицензий в `fonts/`.

# 数据来源

本项目的数据分为两部分：成语词条数据和新闻语料词频。

## 成语词条数据

- 来源：[mapull/chinese-dictionary](https://github.com/mapull/chinese-dictionary)
- 文件：`idiom/idiom.json`
- 本地文件：项目根目录的 `idiom.json`
- 许可：该项目以 MIT License 开源；上游说明其数据汇总自多个公开/开源语料库，部分来源可能无法追溯。
- 处理：本项目保留原始 `idiom.json`，构建时只读取，不修改源文件。

## 词频数据

本项目使用两份公开的中文新闻语料词频统计，为 `idiom.json` 中的四字成语分配出现权重。

### 1. THUOCL 成语词表

- 项目：THUOCL（THU Open Chinese Lexicon）
- 地址：<https://github.com/thunlp/THUOCL>
- 文件：`data/THUOCL_chengyu.txt`
- 条目：8,519 条
- 频次：文档频次（DF），统计自 2008.01–2016.11 的新浪新闻语料
- 说明：THUOCL 项目说明其词表面向大学、研究所、企业、机构及个人免费开放，可用于研究与商业用途。

本仓库直接保存了该成语词表的下载副本，未修改词条或频次。

### 2. THUCNews 四字格类型频次

- 数据集：*Chinese Quadrisyllabic Idioms*
- 作者：Hongwei Zhan（杭州师范大学）
- DOI：<https://doi.org/10.17632/xx2jf6kmzh.1>
- 许可：CC BY 4.0
- 原始文件：`sizige_typeFreqList.rdata`（36,549 字节）
- 来源说明：从 THUCNews 语料统计得到的四字格类型频次表
- 本项目处理：将 RData 列表中的各 `type / f` 表合并为一份“成语 → 频次”映射，保存为 `data/thucnews_frequency.json`。冲突时保留较大频次；除此之外未修改频次。

该数据按 CC BY 4.0 使用，并在本文件和项目 README 中注明来源。若继续分发本项目，请保留该署名与许可信息。

## 未覆盖的成语

两份词表并集覆盖 7,950 条四字成语。`idiom.json` 中其余 37,826 条四字成语没有直接语料频次，构建脚本为它们设置最低权重 `1`，以确保全部 45,776 条成语都有非零出现概率。该最低权重不代表真实频次，只是长尾词的保底权重。

## 成语词条来源

成语词条、拼音、释义、出处、例句与典故来自 [mapull/chinese-dictionary](https://github.com/mapull/chinese-dictionary) 的 `idiom/idiom.json`，项目内保存为根目录的 `idiom.json`，构建过程中未修改源文件。
